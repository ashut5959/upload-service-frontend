import type { UploadOptions, UploadCallbacks, UploadState } from "./type";
import { Storage } from "./storage";
import { postJson } from "./http";
import { uploadChunkWithXhr } from "./xhrUploads";
import { backoff } from "./retry";
import { hashFile } from "./hash";
import { PartUrlCache } from "./partUrls";

type InitResp =
    | {
        instantUpload: true;
        uploadId: string;
        uploadToken: string;
        finalKey: string;
        etag: string;
    }
    | {
        instantUpload: false;
        uploadId: string;
        uploadToken?: string;
        // Chunk size the server actually uses; it may clamp the requested one
        // to the owner's upload settings. Split the file by this, not our own.
        chunkSize?: number;
        partSize?: number; // older servers' name for the same thing
        totalParts?: number;
    };

type PresignPartsResp = {
    parts: { partNumber: number; url: string }[];
    expiresIn?: number;
};

type CompleteResp = {
    status: "staged" | "completed";
    uploadId: string;
    finalKey: string;
    etag: string;
};

const UPLOAD_TOKEN_HEADER = "X-Upload-Token";
const tokenHeader = (token: string) => ({ [UPLOAD_TOKEN_HEADER]: token });

const UPLOAD_PAUSED = "UPLOAD_PAUSED";
const UPLOAD_CANCELED = "UPLOAD_CANCELED";

function isAbortError(err: unknown) {
    return !!err && typeof err === "object" && "name" in err && err.name === "AbortError";
}

export class Uploader {
    opts: Required<UploadOptions>;

    // in-flight chunk requests per uploadId
    controllers = new Map<string, AbortController[]>();

    canceledUploads = new Set<string>();
    pausedUploads = new Set<string>();

    // uploadId -> runId of the run currently allowed to report back
    private activeRuns = new Map<string, string>();

    // file-level concurrency, tracked per run (not per uploadId) so a stale
    // run finishing after pause/resume cannot free the slot of the new run
    private maxParallelFiles = 2;
    private runningRuns = new Set<string>();
    private fileQueue: Array<() => void> = [];

    constructor(opts?: UploadOptions) {
        this.opts = {
            chunkSize: opts?.chunkSize ?? 5 * 1024 * 1024,
            concurrency: opts?.concurrency ?? 4,
            maxRetries: opts?.maxRetries ?? 5,
            apiBase: opts?.apiBase ?? "",
            storageKeyPrefix: opts?.storageKeyPrefix ?? "uploadsdk",
            initFields: opts?.initFields ?? {},
            getHeaders: opts?.getHeaders ?? (async () => ({})),
        };
    }

    setConcurrency(n: number) {
        this.opts.concurrency = n;
    }

    // Applies to uploads started after the change; running ones keep the
    // chunk size they were initialized with.
    setChunkSize(bytes: number) {
        this.opts.chunkSize = bytes;
    }

    setMaxRetries(n: number) {
        this.opts.maxRetries = n;
    }

    // Raising it starts queued files right away; lowering it lets running ones finish.
    setMaxParallelFiles(n: number) {
        this.maxParallelFiles = Math.max(1, n);
        while (this.runningRuns.size < this.maxParallelFiles && this.fileQueue.length > 0) {
            this.fileQueue.shift()!();
        }
    }

    private schedule(run: () => void) {
        if (this.runningRuns.size < this.maxParallelFiles) {
            run();
        } else {
            this.fileQueue.push(run);
        }
    }

    // Idempotent: only the first release of a given run frees a slot.
    private release(runId: string) {
        if (!this.runningRuns.delete(runId)) return;
        const next = this.fileQueue.shift();
        if (next) next();
    }

    private stopRun(uploadId: string) {
        const runId = this.activeRuns.get(uploadId);
        this.activeRuns.delete(uploadId);

        this.controllers.get(uploadId)?.forEach((c) => c.abort());
        this.controllers.delete(uploadId);

        if (runId) this.release(runId);
    }

    // Public: upload file
    async uploadFile(file: File, callbacks?: UploadCallbacks) {
        const totalSize = file.size;
        const providedChunkSize = this.opts.chunkSize;

        // Fingerprint the file off the main thread before touching the network,
        // so the server can tell us whether this content already exists.
        const contentHash = await hashFile(file, (percent) => callbacks?.onHashProgress?.(percent));

        const initResp = await postJson<InitResp>(this.fullUrl("/uploads/init"), {
            ...this.opts.initFields,
            filename: file.name,
            contentType: file.type || "application/octet-stream",
            size: totalSize,
            chunkSize: providedChunkSize,
            contentHash,
        }, await this.opts.getHeaders());

        const uploadId = initResp.uploadId;

        if (initResp.instantUpload) {
            Storage.remove(this.opts.storageKeyPrefix, uploadId);
            callbacks?.onComplete?.({
                uploadId,
                uploadToken: initResp.uploadToken,
                url: initResp.finalKey,
                instant: true,
            });
            return { uploadId, uploadToken: initResp.uploadToken };
        }

        const partSize = initResp.chunkSize ?? initResp.partSize ?? providedChunkSize;
        const totalParts = initResp.totalParts ?? Math.max(1, Math.ceil(totalSize / partSize));

        if (!initResp.uploadToken) throw new Error("Server did not return an upload token");

        const existing = Storage.load(this.opts.storageKeyPrefix, uploadId);
        const state: UploadState = existing ?? {
            uploadId,
            uploadToken: initResp.uploadToken,
            fileName: file.name,
            fileSize: totalSize,
            chunkSize: partSize,
            totalParts,
            contentHash,
            uploadedParts: {},
            status: "queued",
        };

        Storage.save(this.opts.storageKeyPrefix, uploadId, state);

        // Start the transfer in the background; callers get the id right away.
        this.startRun(uploadId, file, state, callbacks);

        return { uploadId, uploadToken: state.uploadToken };
    }

    // pause a running upload (aborts in-flight chunks, keeps persisted state)
    pause(uploadId: string) {
        this.pausedUploads.add(uploadId);
        this.stopRun(uploadId);

        const st = Storage.load(this.opts.storageKeyPrefix, uploadId);
        if (st) {
            st.status = "paused";
            Storage.save(this.opts.storageKeyPrefix, uploadId, st);
        }
    }

    // cancel: abort, drop persisted state and tell the backend to abort
    async cancel(uploadId: string) {
        this.canceledUploads.add(uploadId);
        this.stopRun(uploadId);
        const st = Storage.load(this.opts.storageKeyPrefix, uploadId);
        Storage.remove(this.opts.storageKeyPrefix, uploadId);
        if (!st?.uploadToken) return; // nothing we're allowed to cancel server-side

        try {
            await fetch(this.fullUrl(`/uploads/${uploadId}`), {
                method: "DELETE",
                credentials: "include",
                headers: tokenHeader(st.uploadToken),
            });
        } catch (e) {
            console.warn("Failed to cancel upload on server", e);
        }
    }

    // resume: loads stored state and continues uploading missing parts
    async resume(uploadId: string, file: File, callbacks?: UploadCallbacks) {
        const st = Storage.load(this.opts.storageKeyPrefix, uploadId);
        if (!st) throw new Error("No saved upload state for id: " + uploadId);
        if (st.fileSize !== file.size || st.fileName !== file.name) {
            throw new Error("The attached file does not match the original upload");
        }

        this.pausedUploads.delete(uploadId);

        if (!st.uploadToken) throw new Error("Saved upload has no token; start the upload again");
        await postJson(this.fullUrl("/uploads/init"), { uploadId }, tokenHeader(st.uploadToken));

        this.startRun(uploadId, file, st, callbacks);
    }

    private startRun(uploadId: string, file: File, state: UploadState, callbacks?: UploadCallbacks) {
        const runId = crypto.randomUUID();
        this.activeRuns.set(uploadId, runId);

        const execute = () => {
            this.runningRuns.add(runId);

            this._uploadWithState(file, state, runId, callbacks)
                .then((finished) => {
                    if (!finished || this.activeRuns.get(uploadId) !== runId) return;
                    this.activeRuns.delete(uploadId);
                    callbacks?.onComplete?.({ uploadId, uploadToken: state.uploadToken });
                    Storage.remove(this.opts.storageKeyPrefix, uploadId);
                })
                .catch((err) => {
                    if (this.activeRuns.get(uploadId) !== runId) return;
                    if (err?.message === UPLOAD_CANCELED || err?.message === UPLOAD_PAUSED) return;
                    this.activeRuns.delete(uploadId);
                    callbacks?.onError?.(err);
                })
                .finally(() => {
                    this.release(runId);
                });
        };

        this.schedule(execute);
    }

    private assertRunnable(uploadId: string, runId: string) {
        if (this.canceledUploads.has(uploadId)) throw new Error(UPLOAD_CANCELED);
        if (this.pausedUploads.has(uploadId) || this.activeRuns.get(uploadId) !== runId) {
            throw new Error(UPLOAD_PAUSED);
        }
    }

    // Returns true only when the upload was completed on the server by this run.
    private async _uploadWithState(
        file: File,
        state: UploadState,
        runId: string,
        callbacks?: UploadCallbacks
    ): Promise<boolean> {
        const uploadId = state.uploadId;
        this.assertRunnable(uploadId, runId);

        const partSize = state.chunkSize;
        const totalParts = state.totalParts;
        state.status = "uploading";
        Storage.save(this.opts.storageKeyPrefix, uploadId, state);

        const blobs: Blob[] = [];
        for (let i = 0; i < totalParts; i++) {
            const start = i * partSize;
            blobs.push(file.slice(start, Math.min(start + partSize, file.size)));
        }

        const isDone = (i: number) => typeof state.uploadedParts[i] === "string" && state.uploadedParts[i].length > 0;

        const queue: number[] = [];
        for (let i = 0; i < totalParts; i++) {
            if (!isDone(i)) queue.push(i);
        }

        // Byte-accurate progress: finished parts at their real size plus bytes of parts in flight.
        const inFlightBytes = new Map<number, number>();
        let lastReportedPercent = -1;
        const reportProgress = () => {
            let bytes = 0;
            for (let i = 0; i < totalParts; i++) if (isDone(i)) bytes += blobs[i].size;
            inFlightBytes.forEach((b) => (bytes += b));
            bytes = Math.min(file.size, bytes);
            const percent = file.size > 0 ? Math.round((bytes / file.size) * 100) : 100;
            if (percent !== lastReportedPercent) {
                lastReportedPercent = percent;
                callbacks?.onProgress?.(percent, bytes, file.size);
            }
        };

        if (queue.length > 0) {
            const concurrency = Math.max(1, Math.min(this.opts.concurrency, queue.length));
            const inFlightControllers: AbortController[] = [];
            this.controllers.set(uploadId, inFlightControllers);

            // Part numbers are 1-based on the server; queue holds 0-based indexes.
            const partUrls = new PartUrlCache(
                (partNumbers) =>
                    postJson<PresignPartsResp>(
                        this.fullUrl(`/uploads/${uploadId}/presign-parts`),
                        { partNumbers },
                        tokenHeader(state.uploadToken)
                    ),
                () => queue.map((i) => i + 1)
            );

            const uploadIndex = async (index: number) => {
                for (let attempt = 1; attempt <= this.opts.maxRetries; attempt++) {
                    this.assertRunnable(uploadId, runId);

                    const controller = new AbortController();
                    inFlightControllers.push(controller);
                    try {
                        const url = await partUrls.get(index + 1);

                        let etag: string;
                        try {
                            ({ etag } = await uploadChunkWithXhr(url, blobs[index], controller.signal, (p) => {
                                callbacks?.onPartProgress?.(index, p);
                                inFlightBytes.set(index, Math.round((p / 100) * blobs[index].size));
                                reportProgress();
                            }));
                        } catch (e) {
                            // maybe expired or rejected: the retry signs a fresh URL
                            partUrls.invalidate(index + 1);
                            throw e;
                        }

                        inFlightBytes.delete(index);
                        state.uploadedParts[index] = etag;
                        Storage.save(this.opts.storageKeyPrefix, uploadId, state);
                        reportProgress();

                        try {
                            await postJson(
                                this.fullUrl(`/uploads/${uploadId}/part-complete`),
                                { PartNumber: index + 1, ETag: etag },
                                tokenHeader(state.uploadToken)
                            );
                        } catch (e) {
                            // not fatal: the server receives the full parts list at completion
                            console.warn("part-complete notify failed", e);
                        }
                        return;
                    } catch (err: unknown) {
                        inFlightBytes.delete(index);

                        // Aborted by pause/cancel: stop this worker; the caller decides what happened.
                        if (isAbortError(err) || this.pausedUploads.has(uploadId) || this.canceledUploads.has(uploadId)) {
                            this.assertRunnable(uploadId, runId);
                            throw err;
                        }

                        if (attempt < this.opts.maxRetries) {
                            await backoff(attempt);
                            continue;
                        }

                        state.status = "failed";
                        Storage.save(this.opts.storageKeyPrefix, uploadId, state);
                        throw err;
                    } finally {
                        const idx = inFlightControllers.indexOf(controller);
                        if (idx >= 0) inFlightControllers.splice(idx, 1);
                    }
                }
            };

            const workers: Promise<void>[] = [];
            for (let w = 0; w < concurrency; w++) {
                workers.push(
                    (async () => {
                        while (queue.length > 0) {
                            this.assertRunnable(uploadId, runId);
                            const idx = queue.shift();
                            if (idx === undefined) break;
                            await uploadIndex(idx);
                        }
                    })()
                );
            }

            try {
                await Promise.all(workers);
            } catch (err) {
                // one worker failed for real: stop the siblings before reporting
                inFlightControllers.forEach((c) => c.abort());
                throw err;
            } finally {
                if (this.controllers.get(uploadId) === inFlightControllers) this.controllers.delete(uploadId);
            }
        }

        this.assertRunnable(uploadId, runId);

        await this._completeUploadOnServer(state);
        state.status = "completed";
        Storage.save(this.opts.storageKeyPrefix, uploadId, state);
        return true;
    }

    private async _completeUploadOnServer(state: UploadState) {
        // backend expects parts array in ascending PartNumber order: [{PartNumber, ETag}, ...]
        const parts = Object.keys(state.uploadedParts)
            .map((k) => ({ PartNumber: Number(k) + 1, ETag: state.uploadedParts[Number(k)] }))
            .sort((a, b) => a.PartNumber - b.PartNumber);

        // "staged" is the normal outcome here: the transfer is done, and server-side
        // validation/promotion to permanent storage happens asynchronously. The UI
        // follows that (and video transcoding) by polling GET /uploads/:id.
        await postJson<CompleteResp>(
            this.fullUrl(`/uploads/${state.uploadId}/complete`),
            { parts },
            tokenHeader(state.uploadToken)
        );
    }

    private fullUrl(path: string) {
        const base = this.opts.apiBase?.replace(/\/$/, "");
        if (!base) return path;
        if (path.startsWith("/")) return base + path;
        return base + "/" + path;
    }
}
