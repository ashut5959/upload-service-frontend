export function formatBytes(bytes: number, decimals = 2) {
    if (!bytes) return "0 B";
    const k = 1024;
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
