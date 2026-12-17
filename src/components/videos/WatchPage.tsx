import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, Loader2, VolumeX } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { QualityPicker } from "@/components/player/QualityPicker";
import { useHls } from "@/hooks/useHls";
import { formatBytes, formatTimeAgo } from "@/lib/format";
import { HttpError } from "@/services/upload.api";
import { getVideo, videoHlsUrl, type Video } from "@/services/video.api";
import { previewStore } from "./previewStore";
import { VideoCard, VideoCardSkeleton } from "./VideoCard";
import { useVideoFeed } from "./useVideoFeed";

function Player({ video }: { video: Video }) {
    const ref = useRef<HTMLVideoElement>(null);
    // Continue from where the hover preview was when the card was clicked.
    const [startAt] = useState(() => previewStore.takeResumeTime(video.videoId));
    const { qualities, selected, chooseQuality, playingLabel, error, loading, autoMuted, setAutoMuted } = useHls(
        ref,
        videoHlsUrl(video.videoId),
        { startAt }
    );

    const unmute = () => {
        if (ref.current) ref.current.muted = false;
        setAutoMuted(false);
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="relative aspect-video w-full overflow-hidden bg-black sm:rounded-xl">
                <video
                    ref={ref}
                    controls
                    playsInline
                    poster={video.posterUrl ?? undefined}
                    className="size-full"
                    onVolumeChange={(e) => !e.currentTarget.muted && setAutoMuted(false)}
                />
                {loading && !error && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-white/80">
                        <Loader2 className="size-10 animate-spin" />
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white">
                        <AlertCircle className="size-6 text-red-400" />
                        {error}
                    </div>
                )}
                {/* The browser blocked sound (page opened directly, no click yet). */}
                {autoMuted && !error && (
                    <button
                        type="button"
                        onClick={unmute}
                        className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-sm font-medium text-white hover:bg-black/85"
                    >
                        <VolumeX className="size-4" /> Tap to unmute
                    </button>
                )}
            </div>
            <QualityPicker qualities={qualities} selected={selected} onChoose={chooseQuality} playingLabel={playingLabel} />
        </div>
    );
}

function UpNext({ currentId }: { currentId: string }) {
    const { data, status } = useVideoFeed();
    if (status === "pending") {
        return Array.from({ length: 6 }, (_, i) => <VideoCardSkeleton key={i} variant="compact" />);
    }
    const others = (data?.pages.flatMap((p) => p.items) ?? []).filter((v) => v.videoId !== currentId).slice(0, 20);
    if (others.length === 0) return <p className="text-sm text-muted-foreground">No other videos yet.</p>;
    return others.map((v) => <VideoCard key={v.videoId} video={v} variant="compact" />);
}

export function WatchPage({ videoId }: { videoId: string }) {
    const { data: video, status, error } = useQuery({
        queryKey: ["videos", "one", videoId],
        queryFn: ({ signal }) => getVideo(videoId, signal),
        retry: (count, err) => !(err instanceof HttpError && err.status === 404) && count < 2,
    });

    return (
        <div className="mx-auto flex w-full max-w-[1700px] flex-col gap-6 xl:flex-row">
            <div className="min-w-0 flex-1">
                {status === "pending" && <div className="aspect-video w-full animate-pulse rounded-xl bg-muted" />}

                {status === "error" && (
                    <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl bg-muted text-center">
                        <AlertCircle className="size-8 text-destructive" />
                        <p className="font-medium">
                            {error instanceof HttpError && error.status === 404
                                ? "This video isn't available"
                                : "Could not load the video"}
                        </p>
                        <Button asChild variant="outline">
                            <Link to="/videos">
                                <ArrowLeft /> Back to videos
                            </Link>
                        </Button>
                    </div>
                )}

                {video && (
                    <>
                        {/* keyed: moving to another video builds a fresh player */}
                        <Player key={video.videoId} video={video} />
                        <h1 className="mt-3 text-xl font-semibold leading-snug break-words">{video.title}</h1>
                        <div className="mt-3 flex items-center gap-3">
                            <Avatar className="size-10">
                                <AvatarFallback className="text-sm font-medium">
                                    {video.uploadedById.slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex flex-col">
                                <span className="font-medium">{video.uploadedById}</span>
                                <span className="text-sm text-muted-foreground">
                                    {[video.createdAt && formatTimeAgo(video.createdAt), formatBytes(video.size, 1)]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </div>
                        </div>
                    </>
                )}
            </div>

            <aside className="flex w-full shrink-0 flex-col gap-3 xl:w-[400px]">
                <h2 className="font-semibold">Up next</h2>
                <UpNext currentId={videoId} />
            </aside>
        </div>
    );
}
