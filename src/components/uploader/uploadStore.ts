import { set, get } from "idb-keyval";
import type { UploadUIItem } from "./useUploaderManager";

const KEY = "upload-queue";

type StoredItem = Omit<UploadUIItem, "file"> & { file?: { name?: string; size?: number } };

export async function saveQueue(items: UploadUIItem[]) {
    try {
        await set(
            KEY,
            items.map((i) => ({
                ...i,
                file: undefined, // a File cannot be persisted
                status: i.status === "uploading" ? "paused" : i.status,
            }))
        );
    } catch (e) {
        console.warn("Uploader: failed to persist queue", e);
    }
}

export async function loadQueue(): Promise<UploadUIItem[]> {
    let stored: StoredItem[] = [];
    try {
        stored = (await get(KEY)) ?? [];
    } catch (e) {
        console.warn("Uploader: failed to load queue", e);
    }

    return stored.map((i) => {
        // Nothing is running after a refresh. An item that never got an uploadId
        // has nothing on the server to resume, so it goes back to the queue.
        let status: UploadUIItem["status"] = i.status;
        if (status === "uploading") status = "paused";
        if (status === "hashing") status = "queued";
        if (status === "paused" && !i.uploadId) status = "queued";

        const unfinished = status !== "completed" && status !== "canceled";

        return {
            ...i,
            file: undefined,
            fileName: i.fileName ?? i.file?.name ?? "Unknown file",
            fileSize: i.fileSize ?? i.file?.size ?? 0,
            status,
            speed: undefined,
            eta: undefined,
            _lastBytes: undefined,
            _lastTime: undefined,
            // the File is gone, so every unfinished item needs the user to reattach it
            needsFile: unfinished,
            // Poll finished uploads once more: signed URLs (poster) expire, and a
            // poster may have been added since (backfill).
            server: i.server ? { ...i.server, settled: false } : undefined,
        };
    });
}
