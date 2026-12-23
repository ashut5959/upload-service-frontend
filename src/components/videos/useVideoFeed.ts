import { useEffect, useRef } from "react";
import { keepPreviousData, queryOptions, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { getOwnedToken } from "@/lib/ownedUploads";
import { HttpError } from "@/services/upload.api";
import { getVideo, listVideos, type VideoSort } from "@/services/video.api";
import { engagementApi } from "@/services/engagement.api";

// One video, plus the owner's token when this browser uploaded it (that token
// opens private videos and editing). Shared by the watch page and Continue watching.
export const videoQuery = (videoId: string) =>
    queryOptions({
        queryKey: ["videos", "one", videoId],
        queryFn: async ({ signal }) => {
            const token = await getOwnedToken(videoId);
            return { video: await getVideo(videoId, token, signal), token };
        },
        retry: (count, err) => !(err instanceof HttpError && err.status === 404) && count < 2,
        staleTime: 5 * 60 * 1000,
    });

// The public feed in the given order, or search results when q is set.
export function useVideoFeed(q = "", sort: VideoSort = "latest") {
    // The server ignores sort while searching: keep one cache entry per search.
    const order = q ? "latest" : sort;
    return useInfiniteQuery({
        queryKey: ["videos", "feed", q, order],
        queryFn: ({ pageParam, signal }) => listVideos(pageParam, q, signal, order),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor,
        // While typing, keep showing the last results until the new ones arrive.
        placeholderData: keepPreviousData,
        // Poster URLs are presigned for a few hours; refetching every few
        // minutes keeps them fresh without hammering the API.
        staleTime: 5 * 60 * 1000,
    });
}

// Calls onVisible whenever the returned element scrolls near the viewport.
// Change resetKey (e.g. the page count) to check again: an observer only
// reports changes, so a sentinel still on screen after a page loaded would
// otherwise never trigger the next one.
export function useLoadMoreSentinel(onVisible: () => void, enabled: boolean, resetKey: unknown) {
    const ref = useRef<HTMLDivElement>(null);
    const callback = useRef(onVisible);
    useEffect(() => {
        callback.current = onVisible;
    });

    useEffect(() => {
        const el = ref.current;
        if (!el || !enabled) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) callback.current();
            },
            { rootMargin: "800px 0px" }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [enabled, resetKey]);

    return ref;
}

// Seconds of actual playback (seeking doesn't count) before a play is a view.
const VIEW_AFTER_SEC = 5;
const VIEWED_KEY = "videos.viewed.v1";

function viewedThisSession(): Set<string> {
    try {
        return new Set(JSON.parse(sessionStorage.getItem(VIEWED_KEY) ?? "[]") as string[]);
    } catch {
        return new Set();
    }
}

// Counts one view per video per browser session, once the viewer has really
// watched VIEW_AFTER_SEC seconds (or the whole video, if it is shorter).
// Feed it every timeupdate; the new total goes into the cached video.
export function useViewCounter(videoId: string) {
    const queryClient = useQueryClient();
    const state = useRef({ played: 0, last: -1, sent: false });

    useEffect(() => {
        state.current = { played: 0, last: -1, sent: viewedThisSession().has(videoId) };
    }, [videoId]);

    return (el: HTMLVideoElement) => {
        const s = state.current;
        if (s.sent) return;
        const t = el.currentTime;
        const delta = t - s.last;
        // Small forward steps are playback; jumps are seeks and don't count.
        if (s.last >= 0 && delta > 0 && delta < 1.5) s.played += delta;
        s.last = t;
        const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Infinity;
        const needed = Math.min(VIEW_AFTER_SEC, duration * 0.9);
        if (s.played < needed) return;

        s.sent = true;
        const viewed = viewedThisSession();
        viewed.add(videoId);
        sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...viewed]));
        engagementApi
            .recordView(videoId)
            .then(({ viewCount }) => {
                queryClient.setQueryData(videoQuery(videoId).queryKey, (old) =>
                    old ? { ...old, video: { ...old.video, viewCount } } : old
                );
            })
            .catch(() => {
                // Not counted: forget it, so the next visit to this video tries again.
                const again = viewedThisSession();
                again.delete(videoId);
                sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...again]));
            });
    };
}
