import { useSyncExternalStore } from "react";

// ===========================================================================
// Settings that live only in this browser (localStorage). Nothing here is
// sent to a server: upload limits and video quality are owned by
// upload-service and transcode-service (see services/settings.api.ts).
// ===========================================================================

export const CLIENT_SETTINGS_KEY = "uploads.settings.v1";

export type PlayerQuality = "auto" | "1080" | "720" | "480" | "360";

export type ClientSettings = {
    // Upload
    chunkSizeMB: number; // the server may clamp it to the owner's bounds
    chunkConcurrency: number; // parallel chunk requests per file
    parallelFiles: number; // files uploading at once
    maxRetries: number; // per chunk
    adaptiveSpeed: boolean; // fewer parallel chunks on slow / metered networks
    autoStart: boolean; // start as soon as files are added
    wifiOnly: boolean; // hold uploads while on a cellular connection
    // Appearance
    sizeUnit: "binary" | "decimal"; // 1 KB = 1024 or 1000 bytes
    // Player
    playerQuality: PlayerQuality;
    autoplay: boolean;
    // Notifications
    notifyOnComplete: boolean; // browser notification when an upload / video is done
    warnOnClose: boolean; // ask before closing the tab mid-upload
};

export const DEFAULT_CLIENT_SETTINGS: ClientSettings = {
    chunkSizeMB: 5,
    chunkConcurrency: 4,
    parallelFiles: 2,
    maxRetries: 5,
    adaptiveSpeed: true,
    autoStart: true,
    wifiOnly: false,
    sizeUnit: "binary",
    playerQuality: "auto",
    autoplay: true,
    notifyOnComplete: false,
    warnOnClose: true,
};

// Bounds the form enforces; S3 needs at least 5 MB per part.
export const CLIENT_LIMITS = {
    chunkSizeMB: { min: 5, max: 512 },
    chunkConcurrency: { min: 1, max: 8 },
    parallelFiles: { min: 1, max: 5 },
    maxRetries: { min: 1, max: 10 },
} as const;

const clamp = (n: unknown, { min, max }: { min: number; max: number }, fallback: number) =>
    typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;

// Whatever is stored (older format, hand-edited, missing keys) becomes a valid object.
function sanitize(raw: unknown): ClientSettings {
    const d = DEFAULT_CLIENT_SETTINGS;
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof ClientSettings, unknown>>;
    const bool = (k: keyof ClientSettings, fallback: boolean) => (typeof r[k] === "boolean" ? (r[k] as boolean) : fallback);
    const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T) =>
        options.includes(v as T) ? (v as T) : fallback;
    return {
        chunkSizeMB: clamp(r.chunkSizeMB, CLIENT_LIMITS.chunkSizeMB, d.chunkSizeMB),
        chunkConcurrency: clamp(r.chunkConcurrency, CLIENT_LIMITS.chunkConcurrency, d.chunkConcurrency),
        parallelFiles: clamp(r.parallelFiles, CLIENT_LIMITS.parallelFiles, d.parallelFiles),
        maxRetries: clamp(r.maxRetries, CLIENT_LIMITS.maxRetries, d.maxRetries),
        adaptiveSpeed: bool("adaptiveSpeed", d.adaptiveSpeed),
        autoStart: bool("autoStart", d.autoStart),
        wifiOnly: bool("wifiOnly", d.wifiOnly),
        sizeUnit: oneOf(r.sizeUnit, ["binary", "decimal"] as const, d.sizeUnit),
        playerQuality: oneOf(r.playerQuality, ["auto", "1080", "720", "480", "360"] as const, d.playerQuality),
        autoplay: bool("autoplay", d.autoplay),
        notifyOnComplete: bool("notifyOnComplete", d.notifyOnComplete),
        warnOnClose: bool("warnOnClose", d.warnOnClose),
    };
}

function read(): ClientSettings {
    try {
        const raw = localStorage.getItem(CLIENT_SETTINGS_KEY);
        return sanitize(raw ? JSON.parse(raw) : null);
    } catch {
        return { ...DEFAULT_CLIENT_SETTINGS };
    }
}

let current = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Another tab saved: follow it.
if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
        if (e.key !== CLIENT_SETTINGS_KEY) return;
        current = read();
        emit();
    });
}

export const getClientSettings = () => current;

export function saveClientSettings(next: Partial<ClientSettings>) {
    current = sanitize({ ...current, ...next });
    try {
        localStorage.setItem(CLIENT_SETTINGS_KEY, JSON.stringify(current));
    } catch {
        // private mode / quota: keep it for this session only
    }
    emit();
    return current;
}

export const resetClientSettings = () => saveClientSettings(DEFAULT_CLIENT_SETTINGS);

export function subscribeClientSettings(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function useClientSettings() {
    return useSyncExternalStore(subscribeClientSettings, getClientSettings, getClientSettings);
}
