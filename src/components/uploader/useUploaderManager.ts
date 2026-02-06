import { useEffect, useRef, useState } from "react";
import { Uploader } from "@/sdk/uploader";
import { saveQueue, loadQueue } from "./uploadStore";
import { toast } from "sonner"
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useNetworkQuality } from "@/hooks/useNetworkQuality";

export type UploadUIItem = {
    id: string;
    file: File;
    progress: number;
    status: "queued" | "uploading" | "paused" | "completed" | "failed" | "canceled";
    speed?: string;
    eta?: string;
    uploadId?: string;
    _lastBytes?: number;
    _lastTime?: number;
    needsFile?: boolean;
};

type ToastMap = Record<string, string | number>;


const uploader = new Uploader({
    apiBase: "http://localhost:3001",
    chunkSize: 5 * 1024 * 1024,
    concurrency: 4,
});

const MAX_PARALLEL_FILES = 2;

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

export function useUploaderManager() {
    const [items, setItems] = useState<UploadUIItem[]>([]);
    const [toastIds, setToastIds] = useState<ToastMap>({});
    // const isTabVisible = () => document.visibilityState === "visible";

    const network = useNetworkQuality();

    const throttledConcurrency =
        network.isCellular || network.saveData
            ? 1
            : network.effectiveType === "3g"
                ? 2
                : 4;
    const resumeAttempts = useRef<Record<string, number>>({});


    /* ---------- Load persisted queue ---------- */
    useEffect(() => {
        loadQueue().then(items => {

            console.log(items)
            setItems(items);

            // items.forEach(item => {
            //     if (item.status === "uploading") {
            //         // after reload, treat as paused
            //         uploader.pause(item.uploadId!);
            //     }
            // });
        });
    }, []);


    /* ---------- Persist queue ---------- */
    useEffect(() => {
        saveQueue(items);
    }, [items]);

    const startUpload = async (item: UploadUIItem) => {
        setItems(prev =>
            prev.map(i => i.id === item.id ? { ...i, status: "uploading" } : i)
        );

        // 🔔 create per-file toast
        const toastId = toast.loading(`Uploading ${item.file.name}`, {
            description: "Starting...",
        });

        // save toast id so we can update the SAME toast
        setToastIds(prev => ({ ...prev, [item.id]: toastId }));

        try {
            const { uploadId } = await uploader.uploadFile(item.file, {
                onProgress: (percent, uploaded, total) => {
                    const now = Date.now();

                    setItems(prev =>
                        prev.map(i => {
                            if (i.id !== item.id) return i;

                            const lastBytes = i._lastBytes ?? uploaded;
                            const lastTime = i._lastTime ?? now;

                            const deltaBytes = uploaded - lastBytes;
                            const deltaTime = (now - lastTime) / 1000;

                            const speed = deltaTime > 0 ? deltaBytes / deltaTime : 0;
                            const eta = speed > 0 ? (total - uploaded) / speed : Infinity;

                            // 🔔 update toast
                            const toastId = toastIds[item.id];
                            if (toastId) {
                                toast.loading(`Uploading ${item.file.name}`, {
                                    id: toastId,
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

                onComplete: () => {
                    const toastId = toastIds[item.id];

                    toast.success(`Uploaded ${item.file.name}`, {
                        id: toastId,
                    });

                    setItems(prev =>
                        prev.map(i =>
                            i.id === item.id
                                ? { ...i, status: "completed", progress: 100 }
                                : i
                        )
                    );
                },

                onError: (err) => {
                    const toastId = toastIds[item.id];

                    if (!navigator.onLine) {
                        toast.error("Offline", {
                            id: toastId,
                            description: "Will retry when network is back",
                        });
                        return; // ⛔ DO NOT mark as failed yet
                    }

                    toast.error(`Upload failed: ${item.file.name}`, {
                        id: toastId,
                        description: String(err),
                    });


                    if (err && typeof err === 'object' && 'message' in err && err.message === "UPLOAD_CANCELED") {
                        return;
                    }
                    setItems(prev =>
                        prev.map(i =>
                            i.id === item.id
                                ? { ...i, status: "failed" }
                                : i
                        )
                    );
                },
            });

            setItems(prev =>
                prev.map(i =>
                    i.id === item.id
                        ? { ...i, uploadId }
                        : i
                )
            );
        } catch (error) {
            console.error('Upload error:', error);
        }
    };

    /* ---------- Auto start queue ---------- */
    useEffect(() => {
        const uploading = items.filter(i => i.status === "uploading").length;
        const available = MAX_PARALLEL_FILES - uploading;
        if (available <= 0) return;

        items
            .filter(i => i.status === "queued")
            .slice(0, available)
            .forEach(startUpload);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items]);

    const addFiles = (files: File[]) => {
        const newItems: UploadUIItem[] = files.map(file => ({
            id: crypto.randomUUID(),
            file,
            progress: 0,
            status: "queued",
        }));
        setItems(prev => [...prev, ...newItems]);
    };

    useNetworkStatus({
        onOffline: () => {
            pauseAll();
        },
        onOnline: () => {
            items
                .filter(i => i.status === "paused")
                .forEach(resumeWithBackoff);
        },
    });

    useEffect(() => {
        uploader.setConcurrency(throttledConcurrency);
    }, [throttledConcurrency]);


    const resumeWithBackoff = (item: UploadUIItem) => {
        const attempt = (resumeAttempts.current[item.id] ?? 0) + 1;
        resumeAttempts.current[item.id] = attempt;

        const delay = Math.min(2 ** attempt * 1000, 30_000);

        setTimeout(() => {
            resume(item);
        }, delay);
    };


    const pause = (item: UploadUIItem) => {
        if (!item.uploadId) return;
        console.log("item", item)
        uploader.pause(item.uploadId);
        setItems(prev =>
            prev.map(i => i.id === item.id ? { ...i, status: "paused" } : i)
        );
    };

    // const resume = (item: UploadUIItem) => {
    //     if (!item.uploadId) return;
    //     uploader.resume(item.uploadId, item.file);
    //     setItems(prev =>
    //         prev.map(i => i.id === item.id ? { ...i, status: "uploading" } : i)
    //     );
    // };

    const createProgressHandler = (itemId: string) =>
        (percent: number, uploaded: number, total: number) => {
            const now = Date.now();

            setItems(prev =>
                prev.map(i => {
                    if (i.id !== itemId) return i;

                    const lastBytes = i._lastBytes ?? uploaded;
                    const lastTime = i._lastTime ?? now;

                    const deltaBytes = uploaded - lastBytes;
                    const deltaTime = (now - lastTime) / 1000;

                    const speed = deltaTime > 0 ? deltaBytes / deltaTime : 0;
                    const eta = speed > 0 ? (total - uploaded) / speed : Infinity;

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
        };

    const createCompleteHandler = (itemId: string) => () => {
        setItems(prev =>
            prev.map(i =>
                i.id === itemId ? { ...i, status: "completed", progress: 100 } : i
            )
        );
    };

    const createErrorHandler = (itemId: string) => (err: unknown) => {
        if (err && typeof err === 'object' && 'message' in err && err.message === "UPLOAD_CANCELED") return;

        setItems(prev =>
            prev.map(i =>
                i.id === itemId ? { ...i, status: "failed" } : i
            )
        );
    };

    const resume = (item: UploadUIItem) => {
        if (!item.uploadId) return;

        // 🔥 reset speed tracking
        setItems(prev =>
            prev.map(i =>
                i.id === item.id
                    ? { ...i, _lastBytes: undefined, _lastTime: undefined }
                    : i
            )
        );

        uploader.resume(item.uploadId, item.file, {
            onProgress: createProgressHandler(item.id),
            onComplete: createCompleteHandler(item.id),
            onError: createErrorHandler(item.id),
        });

        setItems(prev =>
            prev.map(i =>
                i.id === item.id ? { ...i, status: "uploading" } : i
            )
        );
    };


    // const cancel = (item: UploadUIItem) => {
    //     if (item.uploadId) uploader.cancel(item.uploadId);
    //     setItems(prev =>
    //         prev.map(i => i.id === item.id ? { ...i, status: "canceled", progress: 0 } : i)
    //     );
    // };
    const cancel = (item: UploadUIItem) => {
        if (!item.uploadId) return;

        uploader.cancel(item.uploadId);

        // 🔥 REMOVE FROM UI QUEUE
        setItems(prev =>
            prev.filter(i => i.id !== item.id)
        );

        toast.warning("Upload cancelled", {
            description: item.file.name,
        });
    };

    const retryAllFailed = () => {
        items
            .filter(i => i.status === "failed")
            .forEach(i => startUpload(i));

        toast.message("Retrying failed uploads", {
            description: `${items.filter(i => i.status === "failed").length} files`,
        });
    };

    const pauseAll = () => {
        items.forEach((item) => {
            if (item.status === "uploading" && item.uploadId) {
                uploader.pause(item.uploadId);
            }
        });

        setItems((prev) =>
            prev.map((i) =>
                i.status === "uploading" ? { ...i, status: "paused" } : i
            )
        );

        toast.message("All uploads paused");
    };

    const resumeAll = () => {
        items.forEach((item) => {
            if (item.status === "paused" && item.uploadId) {
                uploader.resume(item.uploadId, item.file);
            }
        });

        setItems((prev) =>
            prev.map((i) =>
                i.status === "paused" ? { ...i, status: "uploading" } : i
            )
        );

        toast.message("All uploads resumed");
    };



    return { items, setItems, addFiles, startUpload, pause, resume, cancel, retryAllFailed, pauseAll, resumeAll };
}
