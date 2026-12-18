import { authFetch } from "@/auth/session";

export const API_BASE = (import.meta.env.VITE_BASE_API_URL || "http://localhost:3001").replace(/\/$/, "");

export const UPLOAD_TOKEN_HEADER = "X-Upload-Token";

// Server-side upload lifecycle (uploads.state).
export type ServerUploadState =
    | "INIT"
    | "UPLOADING"
    | "STAGED"
    | "VALIDATING"
    | "COMPLETED"
    | "VALIDATION_FAILED"
    | "FAILED"
    | "CANCELED";

// Video pipeline (uploads.processing_state). NONE = not a video, nothing to do.
// SKIPPED: the owner has automatic transcoding off (Settings → Video quality).
export type ProcessingState = "NONE" | "PENDING" | "TRANSCODING" | "READY" | "FAILED" | "SKIPPED";

export type TranscodeStage = "downloading" | "transcoding" | "uploading";

export interface UploadStatus {
    uploadId: string;
    state: ServerUploadState;
    filename: string;
    title: string | null; // null: not set, the filename is shown
    description: string | null;
    visibility: "public" | "unlisted" | "private";
    contentType: string | null;
    size: number;
    processing: {
        state: ProcessingState;
        error: string | null;
        updatedAt: string | null;
        // live while TRANSCODING
        progress: number | null; // 0–100
        stage: TranscodeStage | null;
        etaSec: number | null;
        posterUrl: string | null; // presigned JPEG, expires after a few hours
        hlsPlaylist: string | null;
    };
}

export class HttpError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

// The owner's view of an upload: with its token, or as the signed-in uploader
// (authFetch adds the access token when there is a session).
export async function getUploadStatus(uploadId: string, token?: string, signal?: AbortSignal): Promise<UploadStatus> {
    const res = await authFetch(`${API_BASE}/uploads/${uploadId}`, {
        headers: token ? { [UPLOAD_TOKEN_HEADER]: token } : {},
        credentials: "include",
        signal,
    });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as UploadStatus;
}

// Deletes a finished upload (stored file + video stream) on the server.
// A 404 means it is already gone, which is what the caller wanted.
// Without the token, the signed-in uploader's access token is used (authFetch).
export async function deleteUpload(uploadId: string, token?: string): Promise<void> {
    const res = await authFetch(`${API_BASE}/uploads/${uploadId}`, {
        method: "DELETE",
        headers: token ? { [UPLOAD_TOKEN_HEADER]: token } : {},
        credentials: "include",
    });
    if (!res.ok && res.status !== 404) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
}

export const hlsMasterUrl = (uploadId: string) => `${API_BASE}/uploads/${uploadId}/hls/master.m3u8`;

// Nothing more will change on the server for this upload.
export function isSettled(s: Pick<UploadStatus, "state"> & { processing: { state: ProcessingState } }) {
    if (s.state === "VALIDATION_FAILED" || s.state === "FAILED" || s.state === "CANCELED") return true;
    if (s.state !== "COMPLETED") return false;
    return ["NONE", "READY", "FAILED", "SKIPPED"].includes(s.processing.state);
}
