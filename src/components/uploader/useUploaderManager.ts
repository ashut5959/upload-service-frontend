import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Uploader } from "@/sdk/uploader";
import type { UploadCallbacks } from "@/sdk/type";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useNetworkQuality } from "@/hooks/useNetworkQuality";
import { saveQueue, loadQueue } from "./uploadStore";
import { getClientSettings, useClientSettings } from "@/settings/clientSettings";
import { notify } from "@/settings/notify";
import {
    deleteUpload,
    getUploadStatus,
    HttpError,
    isSettled,
    type ProcessingState,
    type ServerUploadState,
    type TranscodeStage,
} from "@/services/upload.api";

export type UploadUIItem = {
    id: string;
    // A File cannot be persisted, so after a reload this is undefined until the user reattaches it.
    file?: File;
    fileName: string;
    fileSize: number;
    progress: number;
    status: "queued" | "hashing" | "uploading" | "paused" | "completed" | "failed" | "canceled";
    speed?: string;
    eta?: string;
    uploadId?: string;
    _lastBytes?: number;
    _lastTime?: number;
    needsFile?: boolean;
    // Kept after the transfer so we can follow server-side finalization and
    // transcoding, and play the result. Persisted with the queue (IndexedDB).
    uploadToken?: string;
    server?: {
        state: ServerUploadState;
        processing: ProcessingState;
        processingError: string | null;
        progress: number | null;
        stage: TranscodeStage | null;
        etaSec: number | null;
        posterUrl: string | null;
        settled: boolean;
    };
    // the server stopped answering for this upload (deleted, token rejected)
    trackingLost?: boolean;
};

const STATUS_POLL_MS = 4000;

const MB = 1024 * 1024;
const initialSettings = getClientSettings();

const uploader = new Uploader({
    apiBase: import.meta.env.VITE_BASE_API_URL || "http://localhost:3001",
    chunkSize: initialSettings.chunkSizeMB * MB,
    concurrency: initialSettings.chunkConcurrency,
    maxRetries: initialSettings.maxRetries,
    initFields: {
        // TODO: replace with the signed-in user/tenant once auth is wired up.
        // Keep in sync with CURRENT_USER in services/settings.api.ts.
        uploadedById: "1234567",
        uploadedByType: "user",
        tenantId: "1234567",
        metadata: { purpose: "tutorial_video" },
    },
});
uploader.setMaxParallelFiles(initialSettings.parallelFiles);

function formatSpeed(bps: number) {
    if (!bps || !isFinite(bps)) return "--";
    if (bps < 1024) return `${bps.toFixed(0)} B/s`;
    if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
    return `${(bps / 1024 / 1024).toFixed(1)} MB/s`;
}

function formatETA(seconds: number) {
    if (!isFinite(seconds)) return "--";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}m ${s}s`;
}

function errorMessage(err: unknown) {
    return err instanceof Error ? err.message : String(err);
}

export function useUploaderManager() {
    const [items, setItems] = useState<UploadUIItem[]>([]);

    // Refs so async callbacks always see current values instead of a stale render's.
    const itemsRef = useRef(items);
    useEffect(() => {
        itemsRef.current = items;
    }, [items]);
    const toastIds = useRef<Record<string, string | number>>({});
    const resumeAttempts = useRef<Record<string, number>>({});
    const removedIds = useRef(new Set<string>());
    const queueLoaded = useRef(false);

    const settings = useClientSettings();
    const network = useNetworkQuality();
    // "Adaptive speed": never more than the user's setting, fewer on slow or
    // data-saving connections.
    const throttledConcurrency = !settings.adaptiveSpeed
        ? settings.chunkConcurrency
        : Math.min(
              settings.chunkConcurrency,
              network.isCellular || network.saveData ? 1 : network.effectiveType === "3g" ? 2 : settings.chunkConcurrency
          );
    // "WiFi only": hold automatic starts while the browser reports a cellular link.
    const onCellular = network.connectionType === "cellular";
    const holdForWifi = settings.wifiOnly && onCellular;

    useEffect(() => {
        uploader.setConcurrency(throttledConcurrency);
    }, [throttledConcurrency]);

    useEffect(() => {
        uploader.setChunkSize(settings.chunkSizeMB * MB);
        uploader.setMaxRetries(settings.maxRetries);
        uploader.setMaxParallelFiles(settings.parallelFiles);
    }, [settings.chunkSizeMB, settings.maxRetries, settings.parallelFiles]);

    const updateItem = (id: string, patch: Partial<UploadUIItem>) =>
        setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

    /* ---------- Load persisted queue ---------- */
    useEffect(() => {
        let active = true;
        loadQueue().then((saved) => {
            if (!active) return;
            queueLoaded.current = true;
            // keep anything the user added while the queue was loading
            setItems((prev) => [...saved, ...prev]);
        });
        return () => {
            active = false;
        };
    }, []);

    /* ---------- Persist queue (only after it was loaded, so we never overwrite it with []) ---------- */
    useEffect(() => {
        if (queueLoaded.current) saveQueue(items);
    }, [items]);

    const buildCallbacks = (itemId: string, fileName: string): UploadCallbacks => ({
        onProgress: (percent, uploaded, total) => {
            const now = Date.now();
            setItems((prev) =>
                prev.map((i) => {
                    if (i.id !== itemId) return i;

                    const lastBytes = i._lastBytes ?? uploaded;
                    const lastTime = i._lastTime ?? now;
                    const deltaTime = (now - lastTime) / 1000;
                    // keep the previous reading if this update came too soon to measure
                    if (deltaTime > 0 && deltaTime < 0.25 && i.speed) return { ...i, progress: percent };

                    const speed = deltaTime > 0 ? (uploaded - lastBytes) / deltaTime : 0;
                    const eta = speed > 0 ? (total - uploaded) / speed : Infinity;

                    const tId = toastIds.current[itemId];
                    if (tId !== undefined) {
                        toast.loading(`Uploading ${fileName}`, {
                            id: tId,
                            description: `${percent}% • ${formatSpeed(speed)} • ETA ${formatETA(eta)}`,
                        });
                    }

                    return {
                        ...i,
                        progress: percent,
                        speed: formatSpeed(speed),
                        eta: formatETA(eta),
                        _lastBytes: uploaded,
                        _lastTime: now,
                    };
                })
            );
        },

        onComplete: (info) => {
            delete resumeAttempts.current[itemId];
            const tId = toastIds.current[itemId];
            delete toastIds.current[itemId];

            if (getClientSettings().notifyOnComplete) notify("Upload complete", fileName);

            if (info.instant) {
                toast.success(`${fileName} already exists — instant upload!`, {
                    id: tId,
                    description: "Skipped the transfer entirely.",
                    duration: 4000,
                });
            } else {
                toast.success(`Uploaded ${fileName}`, { id: tId, description: undefined, duration: 4000 });
            }

            updateItem(itemId, { status: "completed", progress: 100, uploadToken: info.uploadToken });
        },

        onError: (err) => {
            const tId = toastIds.current[itemId];

            if (!navigator.onLine) {
                // paused items are picked up again when the network comes back
                updateItem(itemId, { status: "paused" });
                toast.error("Offline", {
                    id: tId,
                    description: "Will retry when network is back",
                    duration: 4000,
                });
                return;
            }

            delete toastIds.current[itemId];
            toast.error(`Upload failed: ${fileName}`, {
                id: tId,
                description: errorMessage(err),
                duration: 4000,
            });
            updateItem(itemId, { status: "failed" });
        },
    });

    const startUpload = async (item: UploadUIItem) => {
        const file = item.file;
        if (!file) {
            updateItem(item.id, { needsFile: true });
            return;
        }

        updateItem(item.id, {
            status: "hashing",
            progress: 0,
            speed: undefined,
            eta: undefined,
            _lastBytes: undefined,
            _lastTime: undefined,
        });

        const toastId = toast.loading(`Verifying ${file.name}`, {
            description: "Checking for a duplicate before uploading...",
        });
        toastIds.current[item.id] = toastId;

        const callbacks = buildCallbacks(item.id, file.name);

        try {
            const { uploadId } = await uploader.uploadFile(file, {
                ...callbacks,
                onHashProgress: (percent) => {
                    updateItem(item.id, { progress: percent });
                    toast.loading(`Verifying ${file.name}`, {
                        id: toastId,
                        description: `${percent}% fingerprinted`,
                    });
                },
            });

            // removed by the user while hashing / init was still running
            if (removedIds.current.has(item.id)) {
                uploader.cancel(uploadId);
                return;
            }

            setItems((prev) =>
                prev.map((i) =>
                    i.id === item.id
                        ? { ...i, uploadId, status: i.status === "hashing" ? "uploading" : i.status, progress: i.status === "hashing" ? 0 : i.progress }
                        : i
                )
            );
        } catch (error) {
            if (removedIds.current.has(item.id)) return;
            callbacks.onError?.(error);
        }
    };

    /* ---------- Follow finalization + transcoding of finished uploads ---------- */
    const needsTracking = (i: UploadUIItem) =>
        i.status === "completed" && !!i.uploadId && !!i.uploadToken && !i.trackingLost && !i.server?.settled;
    const trackingCount = items.filter(needsTracking).length;

    useEffect(() => {
        if (trackingCount === 0) return;
        const controller = new AbortController();

        const poll = async () => {
            const targets = itemsRef.current.filter(needsTracking);
            await Promise.all(
                targets.map(async (item) => {
                    try {
                        const s = await getUploadStatus(item.uploadId!, item.uploadToken!, controller.signal);
                        const settled = isSettled(s);
                        const prev = item.server;
                        updateItem(item.id, {
                            server: {
                                state: s.state,
                                processing: s.processing.state,
                                processingError: s.processing.error,
                                progress: s.processing.progress,
                                stage: s.processing.stage,
                                etaSec: s.processing.etaSec,
                                posterUrl: s.processing.posterUrl,
                                settled,
                            },
                        });
                        if (prev?.processing !== "READY" && s.processing.state === "READY") {
                            toast.success(`${item.fileName} is ready to stream`, { duration: 4000 });
                            if (getClientSettings().notifyOnComplete) notify("Video ready to stream", item.fileName);
                        } else if (prev?.processing !== "FAILED" && s.processing.state === "FAILED") {
                            toast.error(`Transcoding failed: ${item.fileName}`, {
                                description: s.processing.error ?? undefined,
                                duration: 6000,
                            });
                        }
                    } catch (err) {
                        if (controller.signal.aborted) return;
                        // 404/401/403 will not fix themselves; anything else is retried next tick
                        if (err instanceof HttpError && [401, 403, 404].includes(err.status)) {
                            updateItem(item.id, { trackingLost: true });
                        }
                    }
                })
            );
        };

        poll();
        const timer = setInterval(poll, STATUS_POLL_MS);
        return () => {
            controller.abort();
            clearInterval(timer);
        };
    }, [trackingCount]);

    const resume = async (item: UploadUIItem) => {
        if (!item.uploadId) return;
        if (!item.file) {
            updateItem(item.id, { needsFile: true });
            return;
        }

        updateItem(item.id, { status: "uploading", _lastBytes: undefined, _lastTime: undefined });

        const tId = toastIds.current[item.id] ?? toast.loading(`Uploading ${item.fileName}`);
        toastIds.current[item.id] = tId;
        const callbacks = buildCallbacks(item.id, item.fileName);

        try {
            await uploader.resume(item.uploadId, item.file, callbacks);
        } catch (error) {
            callbacks.onError?.(error);
        }
    };

    const resumeWithBackoff = (item: UploadUIItem) => {
        const attempt = (resumeAttempts.current[item.id] ?? 0) + 1;
        resumeAttempts.current[item.id] = attempt;
        const delay = Math.min(2 ** attempt * 1000, 30_000);

        setTimeout(() => {
            const current = itemsRef.current.find((i) => i.id === item.id);
            if (current?.status === "paused" && navigator.onLine) resume(current);
        }, delay);
    };

    /* ---------- Warn before closing the tab mid-upload ---------- */
    const transferring = items.some((i) => i.status === "uploading" || i.status === "hashing");
    useEffect(() => {
        if (!settings.warnOnClose || !transferring) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = ""; // older browsers need it set to show the prompt
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [settings.warnOnClose, transferring]);

    /* ---------- Auto start queue ---------- */
    useEffect(() => {
        // Off: queued files wait for "Start now". WiFi only: wait for a non-cellular link.
        if (!settings.autoStart || holdForWifi) return;
        const active = items.filter((i) => i.status === "uploading" || i.status === "hashing").length;
        const available = settings.parallelFiles - active;
        if (available <= 0) return;

        items
            .filter((i) => i.status === "queued" && i.file && !i.needsFile)
            .slice(0, available)
            .forEach(startUpload);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items, settings.autoStart, settings.parallelFiles, holdForWifi]);

    const addFiles = (files: File[]) => {
        const newItems: UploadUIItem[] = files.map((file) => ({
            id: crypto.randomUUID(),
            file,
            fileName: file.name,
            fileSize: file.size,
            progress: 0,
            status: "queued",
        }));
        setItems((prev) => [...prev, ...newItems]);
    };

    const attachFile = (item: UploadUIItem, file: File) => {
        if (file.name !== item.fileName || file.size !== item.fileSize) {
            toast.error("That is not the same file", {
                description: `Expected ${item.fileName}. Pick the original file to resume.`,
            });
            return;
        }
        updateItem(item.id, { file, needsFile: false });
    };

    const pause = (item: UploadUIItem) => {
        if (!item.uploadId) return;
        uploader.pause(item.uploadId);
        updateItem(item.id, { status: "paused" });
    };

    const cancel = (item: UploadUIItem) => {
        removedIds.current.add(item.id);
        if (item.uploadId) uploader.cancel(item.uploadId);

        const tId = toastIds.current[item.id];
        if (tId !== undefined) toast.dismiss(tId);
        delete toastIds.current[item.id];

        setItems((prev) => prev.filter((i) => i.id !== item.id));
        if (item.status === "completed") toast.message("Removed from list", { description: item.fileName });
        else toast.warning("Upload cancelled", { description: item.fileName });
    };

    // Finished upload: delete it on the server too (file, HLS stream, poster).
    const deleteFromServer = async (item: UploadUIItem) => {
        if (!item.uploadId || !item.uploadToken) return cancel(item);
        try {
            await deleteUpload(item.uploadId, item.uploadToken);
        } catch (err) {
            toast.error(`Could not delete ${item.fileName}`, { description: errorMessage(err) });
            return;
        }
        removedIds.current.add(item.id);
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        toast.success("Deleted", { description: item.fileName });
    };

    const retryAllFailed = () => {
        const failed = itemsRef.current.filter((i) => i.status === "failed");
        failed.forEach((i) => startUpload(i));
        toast.message("Retrying failed uploads", { description: `${failed.length} files` });
    };

    const pauseAll = () => {
        itemsRef.current.forEach((item) => {
            if (item.status === "uploading" && item.uploadId) uploader.pause(item.uploadId);
        });
        setItems((prev) => prev.map((i) => (i.status === "uploading" && i.uploadId ? { ...i, status: "paused" } : i)));
        toast.message("All uploads paused");
    };

    const resumeAll = () => {
        itemsRef.current
            .filter((i) => i.status === "paused" && i.uploadId && i.file && !i.needsFile)
            .forEach(resume);
        toast.message("All uploads resumed");
    };

    useNetworkStatus({
        onOffline: pauseAll,
        onOnline: () => {
            itemsRef.current
                .filter((i) => i.status === "paused" && i.uploadId && i.file && !i.needsFile)
                .forEach(resumeWithBackoff);
        },
    });

    return { holdForWifi, items, setItems, addFiles, attachFile, startUpload, pause, resume, cancel, deleteFromServer, retryAllFailed, pauseAll, resumeAll };
}
