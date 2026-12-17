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
export type ProcessingState = "NONE" | "PENDING" | "TRANSCODING" | "READY" | "FAILED";

export type TranscodeStage = "downloading" | "transcoding" | "uploading";

export interface UploadStatus {
    uploadId: string;
    state: ServerUploadState;
    filename: string;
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

export async function getUploadStatus(uploadId: string, token: string, signal?: AbortSignal): Promise<UploadStatus> {
    const res = await fetch(`${API_BASE}/uploads/${uploadId}`, {
        headers: { [UPLOAD_TOKEN_HEADER]: token },
        credentials: "include",
        signal,
    });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as UploadStatus;
}

export const hlsMasterUrl = (uploadId: string) => `${API_BASE}/uploads/${uploadId}/hls/master.m3u8`;

// Nothing more will change on the server for this upload.
export function isSettled(s: Pick<UploadStatus, "state"> & { processing: { state: ProcessingState } }) {
    if (s.state === "VALIDATION_FAILED" || s.state === "FAILED" || s.state === "CANCELED") return true;
    if (s.state !== "COMPLETED") return false;
    return s.processing.state === "NONE" || s.processing.state === "READY" || s.processing.state === "FAILED";
}
