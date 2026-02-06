export type UploadOptions = {
    chunkSize?: number; // bytes, default 5MB
    concurrency?: number; // parallel chunk uploads, default 4
    maxRetries?: number; // per chunk, default 5
    apiBase?: string; // backend base URL, default from env or "/api"
    storageKeyPrefix?: string; // localStorage prefix
};

export type UploadCallbacks = {
    onProgress?: (percent: number, uploadedBytes: number, totalBytes: number) => void;
    onPartProgress?: (partIndex: number, percent: number) => void;
    onError?: (err: unknown) => void;
    onComplete?: (info: { uploadId: string; url?: string }) => void;
    onStateChange?: (state: UploadState) => void;
};

export type PartState = {
    index: number;
    size: number;
    attempts: number;
    status: "idle" | "uploading" | "done" | "error" | "aborted";
    etag?: string;
};

export type UploadState = {
    uploadId: string;
    fileName: string;
    fileSize: number;
    chunkSize: number;
    totalParts: number;
    uploadedParts: { [index: number]: string }; // partIndex => ETag
    status: "queued" | "uploading" | "paused" | "failed" | "completed" | "canceled";
};
