import { useSyncExternalStore } from "react";

// Per-browser watch history: where each video was left off. Kept in
// localStorage until there is a login to store it on the server.

const KEY = "watchHistory.v1";
const MAX_ENTRIES = 200;
// Under this many seconds in, there is nothing worth resuming.
const MIN_RESUME_SEC = 5;
// Closer than this to the end counts as watched to the end.
const FINISHED_TAIL_SEC = 10;
const FINISHED_FRACTION = 0.95;

export interface WatchEntry {
    position: number; // seconds
    duration: number; // seconds, from the player
    finished: boolean;
    updatedAt: number; // ms epoch
}

type History = Record<string, WatchEntry>;

function read(): History {
    try {
        return JSON.parse(localStorage.getItem(KEY) ?? "{}") as History;
    } catch {
        return {};
    }
}

let cache: History = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function write(next: History) {
    // Drop the oldest entries beyond the cap.
    const ids = Object.keys(next);
    if (ids.length > MAX_ENTRIES) {
        ids.sort((a, b) => next[a].updatedAt - next[b].updatedAt)
            .slice(0, ids.length - MAX_ENTRIES)
            .forEach((id) => delete next[id]);
    }
    cache = next;
    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        /* storage full or disabled: keep the in-memory copy */
    }
    emit();
}

// Another tab updated the history.
window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    cache = read();
    emit();
});

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const watchHistory = {
    save(videoId: string, position: number, duration: number) {
        if (!Number.isFinite(duration) || duration <= 0) return;
        const finished = position >= duration - FINISHED_TAIL_SEC || position / duration >= FINISHED_FRACTION;
        // A video glanced at for a few seconds isn't history worth keeping.
        if (!finished && position < MIN_RESUME_SEC && !cache[videoId]) return;
        write({ ...cache, [videoId]: { position, duration, finished, updatedAt: Date.now() } });
    },

    // Where to start this video: null when new, barely started or watched to the end.
    resumePosition(videoId: string): number | null {
        const e = cache[videoId];
        if (!e || e.finished || e.position < MIN_RESUME_SEC) return null;
        return e.position;
    },

    remove(videoId: string) {
        if (!cache[videoId]) return;
        const next = { ...cache };
        delete next[videoId];
        write(next);
    },
};

export const useWatchEntry = (videoId: string) => useSyncExternalStore(subscribe, () => cache[videoId]);

// Videos left part-way, most recent first.
export function useContinueWatching(limit: number) {
    const history = useSyncExternalStore(subscribe, () => cache);
    return Object.entries(history)
        .filter(([, e]) => !e.finished && e.position >= MIN_RESUME_SEC)
        .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
        .slice(0, limit)
        .map(([videoId, entry]) => ({ videoId, entry }));
}
