const API_BASE = import.meta.env.VITE_BASE_API_URL || "http://localhost:3001";
// Operator key for /reports. Anything in a VITE_ variable ships inside the JS
// bundle, so only set this for an internal/admin build of the app.
const ADMIN_API_KEY = import.meta.env.VITE_ADMIN_API_KEY as string | undefined;

export const BUCKETS = ["completed", "processing", "pending", "canceled", "failed"] as const;
export type Bucket = (typeof BUCKETS)[number];
export type BucketCounts = Record<Bucket, number>;

export interface UploadSummary {
    total: number;
    totalBytes: number;
    counts: BucketCounts;
    bytes: BucketCounts;
    byState: Record<string, number>;
    successRate: number | null;
    generatedAt: string;
}

export interface UploadTimeseries {
    days: number;
    from: string;
    points: Array<{ day: string } & BucketCounts>;
}

export interface RecentUpload {
    uploadId: string;
    filename: string;
    contentType: string | null;
    size: number;
    state: string;
    uploadedParts: number | null;
    totalParts: number;
    uploadedById: string;
    tenantId: string | null;
    lastError: string | null;
    createdAt: string;
    updatedAt: string;
}

export const PROCESSING_BUCKETS = ["transcoding", "queued", "ready", "failed"] as const;
export type ProcessingBucket = (typeof PROCESSING_BUCKETS)[number];

export interface TranscodingVideo {
    uploadId: string;
    filename: string;
    size: number;
    processingState: "PENDING" | "TRANSCODING" | "READY" | "FAILED";
    processingError: string | null;
    progress: number | null; // 0–100 while transcoding
    stage: "downloading" | "transcoding" | "uploading" | null;
    etaSec: number | null;
    posterUrl: string | null; // presigned, ~1 hour
    since: string; // when it entered its current state
    uploadedById: string;
    tenantId: string | null;
}

export interface TranscodingReport {
    totalVideos: number;
    counts: Record<ProcessingBucket, number>;
    bytes: Record<ProcessingBucket, number>;
    // running first (position null), then the waiting line (position 1 = next)
    active: Array<TranscodingVideo & { position: number | null }>;
    recentlyFinished: TranscodingVideo[];
    failed: TranscodingVideo[]; // every failed video, newest first (up to 50)
    generatedAt: string;
}

export interface ReportFilter {
    tenantId?: string;
    uploadedById?: string;
}

async function getJson<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
    const res = await fetch(`${API_BASE}${path}?${qs}`, {
        credentials: "include",
        headers: ADMIN_API_KEY ? { "X-Api-Key": ADMIN_API_KEY } : undefined,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as T;
}

async function postJson<T>(path: string): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        credentials: "include",
        headers: ADMIN_API_KEY ? { "X-Api-Key": ADMIN_API_KEY } : undefined,
    });
    if (!res.ok) {
        // the API answers errors as { message } — show that, not the raw body
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? body?.error ?? `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
}

export const reportApi = {
    summary: (f: ReportFilter) => getJson<UploadSummary>("/reports/uploads/summary", { ...f }),
    timeseries: (f: ReportFilter, days: number) =>
        getJson<UploadTimeseries>("/reports/uploads/timeseries", { ...f, days }),
    transcoding: (f: ReportFilter) => getJson<TranscodingReport>("/reports/uploads/transcoding", { ...f }),
    recent: (f: ReportFilter, limit: number, bucket?: Bucket) =>
        getJson<RecentUpload[]>("/reports/uploads/recent", { ...f, limit, bucket }),
};

// Operator actions (same X-Api-Key as the reports).
export const adminApi = {
    retryTranscode: (uploadId: string) =>
        postJson<{ status: "queued"; uploadId: string }>(`/admin/uploads/${uploadId}/transcode/retry`),
};
