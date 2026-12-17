import { useSyncExternalStore } from "react";

// Shared state of the hover previews on the video grid:
//  - only one card previews at a time (activeId),
//  - mute is one setting for every card, kept for the session (YouTube style),
//  - where each preview stopped, so the watch page can continue from there.

const MUTED_KEY = "videoPreview.muted";

type State = { activeId: string | null; muted: boolean };

let state: State = {
    activeId: null,
    muted: sessionStorage.getItem(MUTED_KEY) !== "false",
};
const listeners = new Set<() => void>();
const resumeTimes = new Map<string, number>();

function setState(patch: Partial<State>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const previewStore = {
    start(id: string) {
        if (state.activeId !== id) setState({ activeId: id });
    },
    // Stops the preview only if it is still this card's (a newer hover may have taken over).
    stop(id: string) {
        if (state.activeId === id) setState({ activeId: null });
    },
    setMuted(muted: boolean) {
        sessionStorage.setItem(MUTED_KEY, String(muted));
        setState({ muted });
    },
    saveResumeTime(id: string, seconds: number) {
        resumeTimes.set(id, seconds);
    },
    // Read once: a later visit to the same video starts from the beginning.
    takeResumeTime(id: string) {
        const t = resumeTimes.get(id);
        resumeTimes.delete(id);
        return t;
    },
};

export const useIsPreviewActive = (id: string) =>
    useSyncExternalStore(subscribe, () => state.activeId === id);

export const usePreviewMuted = () => useSyncExternalStore(subscribe, () => state.muted);
