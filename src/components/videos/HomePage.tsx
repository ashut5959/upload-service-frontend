import { Link } from "@tanstack/react-router";
import { AlertCircle, ChevronRight, Flame, Sparkles, Upload, VideoOff } from "lucide-react";
import type { ComponentType } from "react";
import { Button } from "@/components/ui/button";
import type { VideoSort } from "@/services/video.api";
import { ContinueWatching } from "./ContinueWatching";
import { VideoCard, VideoCardSkeleton } from "./VideoCard";
import { useVideoFeed } from "./useVideoFeed";

const ROW = "grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";
// Two rows at the widest layout.
const SHELF_SIZE = 8;

// One section of the home page: the first few videos of a feed order, with a
// link to the full list. Shares its query (and cache) with /videos?sort=…
function Shelf({
    title,
    icon: Icon,
    sort,
}: {
    title: string;
    icon: ComponentType<{ className?: string }>;
    sort: VideoSort;
}) {
    const { data, status, refetch } = useVideoFeed("", sort);
    const videos = data?.pages[0]?.items.slice(0, SHELF_SIZE) ?? [];

    if (status === "success" && videos.length === 0) return null;

    return (
        <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <Icon className="size-5" />
                    {title}
                </h2>
                <Button asChild variant="ghost" size="sm">
                    <Link to="/videos" search={sort === "latest" ? {} : { sort }}>
                        See all <ChevronRight />
                    </Link>
                </Button>
            </div>
            {status === "pending" && (
                <div className={ROW} aria-busy="true" aria-label={`Loading ${title}`}>
                    {Array.from({ length: 4 }, (_, i) => (
                        <VideoCardSkeleton key={i} />
                    ))}
                </div>
            )}
            {status === "error" && (
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <AlertCircle className="size-4 text-destructive" />
                    Could not load {title.toLowerCase()}.
                    <Button variant="outline" size="sm" onClick={() => void refetch()}>
                        Try again
                    </Button>
                </div>
            )}
            {videos.length > 0 && (
                <div className={ROW}>
                    {videos.map((v) => (
                        <VideoCard key={v.videoId} video={v} />
                    ))}
                </div>
            )}
        </section>
    );
}

// The landing page. Public: everything here works signed out (public feed +
// this browser's watch history), no call needs a token.
export function HomePage() {
    // Same query as the Latest shelf: tells whether there is anything at all.
    const latest = useVideoFeed("", "latest");
    const empty = latest.status === "success" && (latest.data.pages[0]?.items.length ?? 0) === 0;

    return (
        <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-10">
            <ContinueWatching />
            {empty ? (
                <div className="flex flex-col items-center gap-3 py-24 text-center">
                    <VideoOff className="size-8 text-muted-foreground" />
                    <p className="font-medium">No videos yet</p>
                    <p className="text-sm text-muted-foreground">
                        Upload a video; it shows up here once it has been processed.
                    </p>
                    <Button asChild>
                        <Link to="/upload">
                            <Upload /> Upload a video
                        </Link>
                    </Button>
                </div>
            ) : (
                <>
                    <Shelf title="Trending" icon={Flame} sort="trending" />
                    <Shelf title="Latest" icon={Sparkles} sort="latest" />
                </>
            )}
        </div>
    );
}
