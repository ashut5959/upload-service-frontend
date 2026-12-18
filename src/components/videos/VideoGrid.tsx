import { Link } from "@tanstack/react-router";
import { AlertCircle, Loader2, SearchX, Upload, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VideoCard, VideoCardSkeleton } from "./VideoCard";
import type { VideoSort } from "@/services/video.api";
import { useLoadMoreSentinel, useVideoFeed } from "./useVideoFeed";

const GRID = "grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

// The feed in the given order, or search results for q.
export function VideoGrid({
    q = "",
    sort = "latest",
    onClearSearch,
}: {
    q?: string;
    sort?: VideoSort;
    onClearSearch?: () => void;
}) {
    const { data, status, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isPlaceholderData } =
        useVideoFeed(q, sort);

    const sentinel = useLoadMoreSentinel(() => {
        if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
    }, status === "success" && hasNextPage, data?.pages.length);

    if (status === "pending") {
        return (
            <div className={GRID} aria-busy="true" aria-label="Loading videos">
                {Array.from({ length: 12 }, (_, i) => (
                    <VideoCardSkeleton key={i} />
                ))}
            </div>
        );
    }

    if (status === "error") {
        return (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
                <AlertCircle className="size-8 text-destructive" />
                <p className="font-medium">Could not load videos</p>
                <p className="max-w-md text-sm text-muted-foreground">{error.message}</p>
                <Button variant="outline" onClick={() => void refetch()}>
                    Try again
                </Button>
            </div>
        );
    }

    const videos = data.pages.flatMap((p) => p.items);

    if (videos.length === 0 && q) {
        return (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
                <SearchX className="size-8 text-muted-foreground" />
                <p className="font-medium">No videos match “{q}”</p>
                <p className="text-sm text-muted-foreground">Try fewer or different words.</p>
                {onClearSearch && (
                    <Button variant="outline" onClick={onClearSearch}>
                        Clear search
                    </Button>
                )}
            </div>
        );
    }

    if (videos.length === 0) {
        return (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
                <VideoOff className="size-8 text-muted-foreground" />
                <p className="font-medium">No videos yet</p>
                <p className="text-sm text-muted-foreground">
                    Upload a video; it shows up here once it has been transcoded.
                </p>
                <Button asChild>
                    <Link to="/upload">
                        <Upload /> Upload a video
                    </Link>
                </Button>
            </div>
        );
    }

    return (
        <>
            {/* Dimmed while the results for a new search are on their way. */}
            <div className={GRID} style={isPlaceholderData ? { opacity: 0.6 } : undefined} aria-busy={isPlaceholderData}>
                {videos.map((v) => (
                    <VideoCard key={v.videoId} video={v} />
                ))}
            </div>
            <div ref={sentinel} className="flex justify-center py-8">
                {isFetchingNextPage && <Loader2 className="size-6 animate-spin text-muted-foreground" />}
            </div>
        </>
    );
}
