import { getClientSettings } from "@/settings/clientSettings";

// Unit base follows the "File sizes" setting: 1 KB = 1024 (default) or 1000 bytes.
export function formatBytes(bytes: number, decimals = 2) {
    if (!bytes) return "0 B";
    const k = getClientSettings().sizeUnit === "decimal" ? 1000 : 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
}

// Short duration for ETAs and "running for": 45s, 3m 10s, 2h 5m.
export function formatDuration(totalSec: number) {
    const sec = Math.max(0, Math.round(totalSec));
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ${sec % 60}s`;
    const h = Math.floor(min / 60);
    if (h < 48) return `${h}h ${min % 60}m`;
    return `${Math.floor(h / 24)}d`;
}

// Video length / playback position, YouTube style: 0:45, 4:32, 1:02:03.
export function formatClock(totalSec: number) {
    const sec = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = String(sec % 60).padStart(2, "0");
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const timeAgoFormat = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const TIME_AGO_STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 365 * 24 * 3600],
    ["month", 30 * 24 * 3600],
    ["week", 7 * 24 * 3600],
    ["day", 24 * 3600],
    ["hour", 3600],
    ["minute", 60],
];

// "3 days ago", "last week", "just now".
export function formatTimeAgo(date: string | Date) {
    const diffSec = (new Date(date).getTime() - Date.now()) / 1000;
    for (const [unit, size] of TIME_AGO_STEPS) {
        if (Math.abs(diffSec) >= size) return timeAgoFormat.format(Math.round(diffSec / size), unit);
    }
    return "just now";
}

const compactNumber = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

// "No views", "1 view", "532 views", "1.2K views".
export function formatViews(count: number) {
    if (count <= 0) return "No views";
    return `${compactNumber.format(count)} ${count === 1 ? "view" : "views"}`;
}

// The uploader as shown on a video: their name, or their id when the name
// isn't known (legacy uploads, or a user auth-service hasn't synced yet).
export function uploaderLabel(video: { uploaderName: string | null; uploadedById: string }) {
    return video.uploaderName?.trim() || video.uploadedById;
}

// Avatar initials: first letters of the first two words of a name ("Asutosh
// Paul" → "AP"), or the first two characters of an id.
export function uploaderInitials(video: { uploaderName: string | null; uploadedById: string }) {
    const words = video.uploaderName?.trim().split(/\s+/).filter(Boolean) ?? [];
    if (words.length >= 2) return (words[0]![0]! + words[1]![0]!).toUpperCase();
    return (words[0] ?? video.uploadedById).slice(0, 2).toUpperCase();
}
