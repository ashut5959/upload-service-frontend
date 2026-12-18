export type UploadOptions = {
    chunkSize?: number; // bytes, default 5MB
    concurrency?: number; // parallel chunk uploads, default 4
    maxRetries?: number; // per chunk, default 5
    apiBase?: string; // backend base URL, default from env or "/api"
    storageKeyPrefix?: string; // localStorage prefix
    initFields?: Record<string, unknown>; // extra fields merged into the /uploads/init body (metadata...)
    getHeaders?: () => Promise<Record<string, string>>; // extra headers for /uploads/init, e.g. Authorization
};

export type UploadCallbacks = {
    onHashProgress?: (percent: number) => void;
    onProgress?: (percent: number, uploadedBytes: number, totalBytes: number) => void;
    onPartProgress?: (partIndex: number, percent: number) => void;
    onError?: (err: unknown) => void;
    // uploadToken is the only credential for this upload once it is done (status, playback):
    // the SDK drops its saved state after completion, so callers that need it must keep it.
    onComplete?: (info: { uploadId: string; uploadToken: string; url?: string; instant?: boolean }) => void;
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
    contentHash: string;
    // Secret from /uploads/init; sent as X-Upload-Token on every later call.
    uploadToken: string;
    uploadedParts: { [index: number]: string }; // partIndex => ETag
    status: "queued" | "uploading" | "paused" | "failed" | "completed" | "canceled";
};
