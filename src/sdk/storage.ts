import type { UploadState } from "./type";

export const Storage = {
    key(prefix: string, uploadId: string) {
        return `${prefix}:${uploadId}`;
    },

    save(prefix: string, uploadId: string, state: UploadState) {
        try {
            localStorage.setItem(this.key(prefix, uploadId), JSON.stringify(state));
        } catch (e) {
            console.warn("Uploader: failed to save state", e);
        }
    },

    load(prefix: string, uploadId: string): UploadState | null {
        const raw = localStorage.getItem(this.key(prefix, uploadId));
        if (!raw) return null;
        try {
            return JSON.parse(raw) as UploadState;
        } catch {
            return null;
        }
    },

    remove(prefix: string, uploadId: string) {
        localStorage.removeItem(this.key(prefix, uploadId));
    },
};
