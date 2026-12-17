import { useEffect, useRef } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { listVideos } from "@/services/video.api";

export function useVideoFeed() {
    return useInfiniteQuery({
        queryKey: ["videos", "feed"],
        queryFn: ({ pageParam, signal }) => listVideos(pageParam, signal),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor,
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
