import { get } from "idb-keyval";

// Until there is a real login, "owner" means: this browser uploaded the video
// and still has its upload token in the persisted upload queue (IndexedDB).

const QUEUE_KEY = "upload-queue"; // same key as components/uploader/uploadStore.ts

type StoredQueueItem = { uploadId?: string; uploadToken?: string };

export async function getOwnedToken(uploadId: string): Promise<string | undefined> {
    try {
        const items = ((await get(QUEUE_KEY)) ?? []) as StoredQueueItem[];
        return items.find((i) => i.uploadId === uploadId)?.uploadToken;
    } catch {
        return undefined; // IndexedDB unavailable (private mode): just not the owner
    }
}
