import { set, get } from "idb-keyval";
import type { UploadUIItem } from "./useUploaderManager";

const KEY = "upload-queue";

export async function saveQueue(items: UploadUIItem[]) {
    await set(
        KEY,
        items.map(i => ({
            ...i,
            file: undefined, // cannot persist File
            status: i.status === "uploading" ? "paused" : i.status,
        }))
    );
}


export async function loadQueue(): Promise<UploadUIItem[]> {
    const items: UploadUIItem[] = (await get(KEY)) ?? [];

    return items.map(i => ({
        ...i,
        // Nothing is uploading after refresh
        status: i.status === "uploading" ? "paused" : i.status,

        // 👇 tells UI that file must be re-attached
        needsFile: i.status === "paused" && !i.file,
    }));
}