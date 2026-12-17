import { API_BASE, HttpError } from "@/services/upload.api";

// ===========================================================================
// Server-side settings. Each service owns its own part and is called
// directly; nothing here is shared between them:
//   upload-service    → upload limits      (upload_settings)
//   transcode-service → video quality      (transcode_profiles, transcode_settings)
// Both use optimistic locking: send back the version you read; a 409 means
// someone saved in between, so reload and try again.
// ===========================================================================

export const TRANSCODE_API_BASE = (import.meta.env.VITE_TRANSCODE_API_URL || "http://localhost:3002").replace(/\/$/, "");

// TODO: replace with the signed-in user/tenant once auth is wired up.
// Must match the uploadedById/tenantId the uploader sends (useUploaderManager.ts).
export const CURRENT_USER = { userId: "1234567", tenantId: "1234567", userType: "user" };

const identityHeaders = () => ({
    "X-User-Id": CURRENT_USER.userId,
    "X-Tenant-Id": CURRENT_USER.tenantId,
    "X-User-Type": CURRENT_USER.userType,
});

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
        ...init,
        headers: { "Content-Type": "application/json", ...identityHeaders(), ...init.headers },
    });
    if (!res.ok) {
        let message = `HTTP ${res.status}`;
        try {
            const body = await res.json();
            message = body?.message ?? body?.error ?? message;
        } catch {
            // not JSON
        }
        throw new HttpError(res.status, message);
    }
    return (await res.json()) as T;
}

export type HistoryEntry = {
    version: number;
    changedBy: string | null;
    changedAt: string;
    oldValue: Record<string, unknown> | null;
    newValue: Record<string, unknown>;
};

// ---------------------------------------------------------------- uploads

export type UploadSettingsValues = {
    maxFileSizeBytes: number | null; // null: the service limit
    allowedContentTypes: string[] | null; // null: every type
    minChunkSize: number | null;
    maxChunkSize: number | null;
    dedupEnabled: boolean;
    incompleteExpiryHours: number;
};

export type UploadSettings = UploadSettingsValues & {
    version: number; // 0: never saved, defaults
    updatedAt: string | null;
    updatedBy: string | null;
};

export type UploadLimits = {
    maxFileSizeBytes: number;
    minChunkSize: number;
    maxChunkSize: number;
    maxIncompleteExpiryHours: number;
    allowedContentTypes: string[] | null;
};

export type UploadSettingsResponse = { settings: UploadSettings; limits: UploadLimits };

export const getUploadSettings = () => request<UploadSettingsResponse>(`${API_BASE}/settings`);

export const saveUploadSettings = (version: number, values: UploadSettingsValues) =>
    request<UploadSettingsResponse>(`${API_BASE}/settings`, {
        method: "PUT",
        body: JSON.stringify({ version, ...values }),
    });

export const getUploadSettingsHistory = () =>
    request<{ history: HistoryEntry[] }>(`${API_BASE}/settings/history`).then((r) => r.history);

// ---------------------------------------------------------------- transcoding

export type Rendition = { height: number; bitrateKbps: number };

export type TranscodeProfile = {
    id: string;
    tenantId: string | null; // null: built-in, available to everyone
    name: string;
    renditions: Rendition[];
    ffmpegPreset: string;
    posterAtSec: number | null; // null: about 10% into the video
    hlsSegmentSec: number;
    isDefault: boolean;
};

export type TranscodeSettingsValues = {
    profileId: string;
    autoTranscode: boolean;
    customRenditions: number[] | null; // heights from the profile; null: all of them
};

export type TranscodeSettings = TranscodeSettingsValues & {
    version: number;
    updatedAt: string | null;
    updatedBy: string | null;
};

export type TranscodeSettingsResponse = { settings: TranscodeSettings; profiles: TranscodeProfile[] };

export const getTranscodeSettings = () => request<TranscodeSettingsResponse>(`${TRANSCODE_API_BASE}/settings`);

export const saveTranscodeSettings = (version: number, values: TranscodeSettingsValues) =>
    request<TranscodeSettingsResponse>(`${TRANSCODE_API_BASE}/settings`, {
        method: "PUT",
        body: JSON.stringify({ version, ...values }),
    });

export const getTranscodeSettingsHistory = () =>
    request<{ history: HistoryEntry[] }>(`${TRANSCODE_API_BASE}/settings/history`).then((r) => r.history);

// ---------------------------------------------------------------- status

export type ServiceStatus = {
    name: string;
    ok: boolean;
    latencyMs: number | null;
    details: Record<string, unknown> | null;
    error: string | null;
};

// GET /status of one service, with a timeout so a hung service shows as down.
export async function getServiceStatus(name: string, base: string): Promise<ServiceStatus> {
    const started = performance.now();
    try {
        const res = await fetch(`${base}/status`, { signal: AbortSignal.timeout(5000) });
        const details = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        return {
            name,
            ok: res.ok,
            latencyMs: Math.round(performance.now() - started),
            details,
            error: res.ok ? null : `HTTP ${res.status}`,
        };
    } catch (err) {
        return {
            name,
            ok: false,
            latencyMs: null,
            details: null,
            error: err instanceof Error ? err.message : String(err),
        };
    }
}
