// uploader.ts (updated)
import type { UploadOptions, UploadCallbacks, UploadState } from "./type";
import { Storage } from "./storage";
import { postJson } from "./http";
import { uploadChunkWithXhr } from "./xhrUploads";
import { backoff } from "./retry";

type InitResp = {
    uploadId: string;
    partSize?: number; // server can suggest part size
    totalParts?: number;
};

type PresignResp = {
    url: string;
    expiresIn?: number;
    // If your backend returns extra headers required for upload, include them:
    // headers?: Record<string,string>;
};
const UPLOAD_PAUSED = "UPLOAD_PAUSED";


export class Uploader {
    opts: Required<UploadOptions>;

    // in-memory controllers per uploadId -> AbortController[]
    controllers = new Map<string, AbortController[]>();

    // HARD cancel flag (critical)
    canceledUploads = new Set<string>();

    // HARD pause flag
    pausedUploads = new Set<string>();

    // uploader.ts
    private activeRuns = new Map<string, string>();

    private maxParallelFiles = 2;
    private runningFiles = new Set<string>();
    private fileQueue: Array<() => void> = [];




    constructor(opts?: UploadOptions) {
        this.opts = {
            chunkSize: opts?.chunkSize ?? 5 * 1024 * 1024,
            concurrency: opts?.concurrency ?? 4,
            maxRetries: opts?.maxRetries ?? 5,
            apiBase: opts?.apiBase ?? (typeof window !== "undefined" ? "" : ""),
            storageKeyPrefix: opts?.storageKeyPrefix ?? "uploadsdk",
        };
    }

    // inside uploader.ts
    setConcurrency(n: number) {
        this.opts.concurrency = n;
    }

    private schedule(run: () => void) {
        if (this.runningFiles.size < this.maxParallelFiles) {
            run();
        } else {
            this.fileQueue.push(run);
        }
    }

    private release(uploadId: string) {
        this.runningFiles.delete(uploadId);

        const next = this.fileQueue.shift();
        if (next) next();
    }


    // Public: upload file
    async uploadFile(file: File, callbacks?: UploadCallbacks) {
        const totalSize = file.size;
        const providedChunkSize = this.opts.chunkSize;

        // Step A: request backend to init upload and get metadata (no presigned URLs)
        const initResp = await postJson<InitResp>(this.fullUrl("/uploads/init"), {
            filename: file.name,
            contentType: file.type || "application/octet-stream",
            size: totalSize,
            chunkSize: providedChunkSize,
            uploadedById: "1234567",
            uploadedByType: "user",
            tenantId: "1234567",
            metadata: {
                purpose: "tutorial_video",
            },
        });

        const uploadId = initResp.uploadId;
        const partSize = initResp.partSize ?? providedChunkSize;
        const totalParts = initResp.totalParts ?? Math.max(1, Math.ceil(totalSize / partSize));

        // Create or load persisted state
        const existing = Storage.load(this.opts.storageKeyPrefix, uploadId);
        const state: UploadState = existing ?? {
            uploadId,
            fileName: file.name,
            fileSize: totalSize,
            chunkSize: partSize,
            totalParts,
            uploadedParts: {},
            status: "queued",
        };

        // persist initial state
        Storage.save(this.opts.storageKeyPrefix, uploadId, state);

        // // Start upload orchestration
        // 🔥 IMPORTANT: start upload asynchronously (do NOT await)
        this.startRun(uploadId, file, state, callbacks)

        // ✅ RETURN IMMEDIATELY
        return { uploadId };
    }

    // pause a running upload (sets status and aborts in-flight chunks)
    pause(uploadId: string) {

        console.log("uploadId", uploadId)
        // 🔥 mark paused
        this.pausedUploads.add(uploadId);
        this.activeRuns.delete(uploadId);

        // abort ALL in-flight requests
        const controllers = this.controllers.get(uploadId);
        controllers?.forEach(c => c.abort());
        this.controllers.delete(uploadId);
        this.release(uploadId); // 🔥 free slot

        const st = Storage.load(this.opts.storageKeyPrefix, uploadId);
        if (st) {
            st.status = "paused";
            Storage.save(this.opts.storageKeyPrefix, uploadId, st);
        }
    }

    // cancel: abort + remove persisted state and tell backend to abort (optional)
    async cancel(uploadId: string) {
        // 🔴 HARD STOP
        this.canceledUploads.add(uploadId);
        this.activeRuns.delete(uploadId);

        const ctrls = this.controllers.get(uploadId);
        ctrls?.forEach(c => c.abort());
        this.controllers.delete(uploadId);

        this.release(uploadId); // 🔥 free slot
        Storage.remove(this.opts.storageKeyPrefix, uploadId);

        try {
            await fetch(this.fullUrl(`/uploads/${uploadId}`), {
                method: "DELETE",
            });
        } catch {
            // ignore
            // this.canceledUploads.delete(uploadId);
            // Storage.remove(this.opts.storageKeyPrefix, uploadId);
            console.log("Failed to cancel upload on server");
        }
    }

    // resume: loads stored state and continues uploading missing parts
    async resume(uploadId: string, file: File, callbacks?: UploadCallbacks) {
        // 🔥 unpause
        this.pausedUploads.delete(uploadId);
        const st = Storage.load(this.opts.storageKeyPrefix, uploadId);
        if (!st) throw new Error("No saved upload state for id: " + uploadId);

        await postJson(this.fullUrl("/uploads/init"), { uploadId });

        this.startRun(uploadId, file, st, callbacks);
        // Storage.remove(this.opts.storageKeyPrefix, uploadId);
    }

    private startRun(
        uploadId: string,
        file: File,
        state: UploadState,
        callbacks?: UploadCallbacks
    ) {
        const runId = crypto.randomUUID();
        this.activeRuns.set(uploadId, runId);

        const execute = () => {
            this.runningFiles.add(uploadId);

            this._uploadWithState(file, state, runId, callbacks)
                .then(() => {
                    if (this.activeRuns.get(uploadId) !== runId) return;

                    callbacks?.onComplete?.({ uploadId });
                    Storage.remove(this.opts.storageKeyPrefix, uploadId);
                })
                .catch((err) => {
                    if (this.activeRuns.get(uploadId) !== runId) return;
                    if (err?.message === "UPLOAD_CANCELED") return;

                    callbacks?.onError?.(err);
                })
                .finally(() => {
                    this.release(uploadId); // 🔥 IMPORTANT
                });
        };

        this.schedule(execute); // 🔥 RESPECT GLOBAL CONCURRENCY
    }

    // INTERNAL: orchestrate uploads based on state + per-part presign requests
    private async _uploadWithState(file: File, state: UploadState, runId: string, callbacks?: UploadCallbacks) {
        if (this.activeRuns.get(state.uploadId) !== runId) return;
        if (this.canceledUploads.has(state.uploadId)) {
            throw new Error("UPLOAD_CANCELED");
        }

        if (this.pausedUploads.has(state.uploadId)) {
            throw new Error(UPLOAD_PAUSED); // ⛔ do NOT start workers
        }
        if (this.canceledUploads.has(state.uploadId)) {
            throw new Error("UPLOAD_CANCELED");
        }
        const partSize = state.chunkSize;
        const totalParts = state.totalParts;
        state.status = "uploading";
        Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);

        // pre-slice blobs once
        const blobs: Blob[] = [];
        for (let i = 0; i < totalParts; i++) {
            const start = i * partSize;
            const end = Math.min(start + partSize, file.size);
            blobs.push(file.slice(start, end));
        }

        // create queue of indices to upload (skip already uploaded)
        const queue: number[] = [];
        for (let i = 0; i < totalParts; i++) {
            if (typeof state.uploadedParts[i] === "string" && state.uploadedParts[i].length > 0) {
                continue; // already uploaded
            }
            queue.push(i);
        }

        // if queue empty, call complete immediately
        if (queue.length === 0) {
            await this._completeUploadOnServer(state);
            state.status = "completed";
            Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);
            return;
        }

        // concurrency worker pool
        const concurrency = Math.max(1, Math.min(this.opts.concurrency, queue.length));
        const inFlightControllers: AbortController[] = [];
        this.controllers.set(state.uploadId, inFlightControllers);

        let lastReportedPercent = -1;

        // worker function
        const uploadIndex = async (index: number) => {
            let attempt = 0;
            while (attempt < this.opts.maxRetries) {
                if (this.canceledUploads.has(state.uploadId)) {
                    throw new Error("UPLOAD_CANCELED");
                }

                if (this.pausedUploads.has(state.uploadId)) {
                    throw new Error(UPLOAD_PAUSED); // ⛔ stop this worker
                }
                if (this.canceledUploads.has(state.uploadId)) {
                    throw new Error("UPLOAD_CANCELED");
                }
                attempt++;
                const controller = new AbortController();
                inFlightControllers.push(controller);
                try {
                    // -------------- NEW: request presigned URL for this part ----------------
                    const presignResp = await postJson<PresignResp>(
                        this.fullUrl(`/uploads/${state.uploadId}/presign-part`),
                        { partNumber: index + 1 } // server expects 1-based PartNumber
                    );
                    const uploadUrl = presignResp.url;
                    // optional: if server returns headers required for PUT, capture them
                    // const extraHeaders = presignResp.headers || {};
                    // -----------------------------------------------------------------------

                    // per-part progress callback maps to onPartProgress
                    const { etag } = await uploadChunkWithXhr(
                        uploadUrl,
                        blobs[index],
                        controller.signal,
                        (p) => {
                            callbacks?.onPartProgress?.(index, p);
                            // compute coarse file-level progress including progress p for this part
                            const already = Object.keys(state.uploadedParts).length * partSize;
                            const currentPartBytes = Math.round((p / 100) * blobs[index].size);
                            const bytes = Math.min(file.size, already + currentPartBytes);
                            const percent = Math.round((bytes / file.size) * 100);
                            if (percent !== lastReportedPercent) {
                                lastReportedPercent = percent;
                                callbacks?.onProgress?.(percent, bytes, file.size);
                            }
                        }
                    );

                    // success: remove controller from array
                    const idx = inFlightControllers.indexOf(controller);
                    if (idx >= 0) inFlightControllers.splice(idx, 1);

                    // save ETag in state (use index as 0-based; server expects 1-based PartNumber later)
                    state.uploadedParts[index] = etag ?? "";
                    Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);

                    // inform backend about part completion (optional per your backend design)
                    try {
                        await postJson(this.fullUrl(`/uploads/${state.uploadId}/part-complete`), {
                            PartNumber: index + 1,
                            ETag: etag,
                        });
                    } catch (e) {
                        // do not fail entire upload if part-complete fails; server may accept at finalization
                        console.warn("part-complete notify failed", e);
                    }

                    // update overall progress event
                    const uploadedPartsCount = Object.keys(state.uploadedParts).length;
                    const uploadedBytes = Math.min(file.size, uploadedPartsCount * partSize);
                    const overallPercent = Math.round((uploadedBytes / file.size) * 100);
                    callbacks?.onProgress?.(overallPercent, uploadedBytes, file.size);

                    return; // part uploaded
                } catch (err: unknown) {
                    // if abort then bubble up to caller so that pause/cancel can be respected
                    // if (err?.name === "AbortError" || err?.name === "DOMException") {
                    //     state.status = "paused";
                    //     Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);
                    //     throw err;
                    // }
                    // 🟡 PAUSE → swallow abort
                    if (
                        (err && typeof err === 'object' && 'name' in err && (err.name === "AbortError" || err.name === "DOMException")) ||
                        this.pausedUploads.has(state.uploadId)
                    ) {
                        state.status = "paused";
                        Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);
                        return; // ✅ STOP worker quietly
                    }
                    // otherwise retry with backoff
                    if (attempt < this.opts.maxRetries) {
                        await backoff(attempt);
                        continue;
                    }

                    // 🔴 real failure
                    state.status = "failed";
                    Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);
                    throw err;
                }
            }
        };

        // start workers
        const workers: Promise<void>[] = [];
        for (let w = 0; w < concurrency; w++) {
            const worker = (async () => {
                while (queue.length > 0) {
                    if (this.activeRuns.get(state.uploadId) !== runId) return;
                    if (this.canceledUploads.has(state.uploadId)) {
                        throw new Error("UPLOAD_CANCELED");
                    }

                    if (this.pausedUploads.has(state.uploadId)) {
                        throw new Error(UPLOAD_PAUSED); // ⛔ stop worker immediately
                    }
                    if (this.canceledUploads.has(state.uploadId)) {
                        throw new Error("UPLOAD_CANCELED");
                    }
                    const idx = queue.shift();
                    if (idx === undefined) break;
                    await uploadIndex(idx);
                }
            })();
            workers.push(worker);
        }

        // await workers
        try {
            await Promise.all(workers);
        } catch (err) {
            // if aborted or failed, propagate
            throw err;
        } finally {
            this.controllers.delete(state.uploadId);
        }
        if (this.canceledUploads.has(state.uploadId)) return;
        if (this.pausedUploads.has(state.uploadId)) return;
        // ❌ DO NOT COMPLETE IF CANCELED
        if (this.canceledUploads.has(state.uploadId)) return;
        if (this.activeRuns.get(state.uploadId) !== runId) return;
        // final step: call complete api with parts list
        await this._completeUploadOnServer(state);
        state.status = "completed";
        Storage.save(this.opts.storageKeyPrefix, state.uploadId, state);
    }

    private async _completeUploadOnServer(state: UploadState) {
        // backend expects parts array in ascending PartNumber order: [{PartNumber, ETag}, ...]
        const parts = Object.keys(state.uploadedParts)
            .map((k) => ({ PartNumber: Number(k) + 1, ETag: state.uploadedParts[Number(k)] }))
            .sort((a, b) => a.PartNumber - b.PartNumber);

        await postJson(this.fullUrl(`/uploads/${state.uploadId}/complete`), { parts });
    }

    private fullUrl(path: string) {
        const base = this.opts.apiBase?.replace(/\/$/, "");
        if (!base) return path;
        if (path.startsWith("/")) return base + path;
        return base + "/" + path;
    }
}
