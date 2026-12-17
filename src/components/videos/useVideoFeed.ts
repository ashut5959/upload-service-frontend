import { useEffect, useRef } from "react";
import { queryOptions, useInfiniteQuery } from "@tanstack/react-query";
import { getOwnedToken } from "@/lib/ownedUploads";
import { HttpError } from "@/services/upload.api";
import { getVideo, listVideos } from "@/services/video.api";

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
