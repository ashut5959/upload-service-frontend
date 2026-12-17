import { useQueries } from "@tanstack/react-query";
import { useContinueWatching } from "@/lib/watchHistory";
import { VideoCard } from "./VideoCard";
import { videoQuery } from "./useVideoFeed";

const ROW = "grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

// Videos this browser left part-way, newest first. Ones that were deleted or
// made private since are skipped (their lookup fails).
export function ContinueWatching() {
    const recent = useContinueWatching(4);
    const results = useQueries({ queries: recent.map(({ videoId }) => videoQuery(videoId)) });
    const videos = results.flatMap((r) => (r.data ? [r.data.video] : []));

    if (videos.length === 0) return null;

    return (
        <section className="flex flex-col gap-4 border-b pb-8">
            <h2 className="text-lg font-semibold">Continue watching</h2>
            <div className={ROW}>
                {videos.map((v) => (
                    <VideoCard key={v.videoId} video={v} />
                ))}
            </div>
        </section>
    );
}
