import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, Loader2, Pencil, RotateCcw, VolumeX } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlayerControls } from "@/components/player/PlayerControls";
import { useHls } from "@/hooks/useHls";
import { formatBytes, formatClock, formatTimeAgo, formatViews, uploaderInitials, uploaderLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { watchHistory } from "@/lib/watchHistory";
import { HttpError } from "@/services/upload.api";
import { videoHlsUrl, type Video } from "@/services/video.api";
import { previewStore } from "./previewStore";
import { VideoCard, VideoCardSkeleton } from "./VideoCard";
import { VideoDetailsDialog } from "./VideoDetailsDialog";
import { LikeButton } from "./LikeButton";
import { VISIBILITY_META } from "./visibility";
import { useVideoFeed, useViewCounter, videoQuery } from "./useVideoFeed";

// How often the playback position is written to the watch history while playing.
const SAVE_EVERY_SEC = 5;

function Player({ video, token }: { video: Video; token?: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    // State, not a ref: the controls portal their menu into it while rendering.
    const [container, setContainer] = useState<HTMLDivElement | null>(null);
    // Where to begin: the hover preview just clicked, else where this browser left off.
    const [resume] = useState(() => {
        const fromPreview = previewStore.takeResumeTime(video.videoId);
        if (fromPreview !== undefined) return { at: fromPreview, fromHistory: false };
        const fromHistory = watchHistory.resumePosition(video.videoId);
        return fromHistory !== null ? { at: fromHistory, fromHistory: true } : null;
    });
    const [showResumed, setShowResumed] = useState(resume?.fromHistory ?? false);
    const lastSaved = useRef(0);
    // Last position seen while playing. Saved from here on unmount: by then the
    // player is torn down and the element's currentTime is already reset.
    const position = useRef({ time: 0, duration: 0 });
    const countView = useViewCounter(video.videoId, token);

    const { qualities, selected, chooseQuality, playingLabel, error, loading, autoMuted, setAutoMuted } = useHls(
        ref,
        videoHlsUrl(video.videoId),
        // The owner without this browser's upload token is signed in: playlists get the
        // access token. Not keyed on visibility, so making it private doesn't reload playback.
        { startAt: resume?.at, token, auth: video.canEdit && !token }
    );

    const track = (el: HTMLVideoElement) => {
        if (el.currentTime > 0) position.current = { time: el.currentTime, duration: el.duration };
    };
    const save = () => {
        const { time, duration } = position.current;
        if (time > 0) watchHistory.save(video.videoId, time, duration);
    };

    // Also save on leaving the page (route change, or closing the tab).
    useEffect(() => {
        const id = video.videoId;
        const onLeave = () => {
            const { time, duration } = position.current;
            if (time > 0) watchHistory.save(id, time, duration);
        };
        window.addEventListener("pagehide", onLeave);
        return () => {
            window.removeEventListener("pagehide", onLeave);
            onLeave();
        };
    }, [video.videoId]);

    // The "resumed" chip goes away on its own after a few seconds.
    useEffect(() => {
        if (!showResumed) return;
        const t = window.setTimeout(() => setShowResumed(false), 8000);
        return () => window.clearTimeout(t);
    }, [showResumed]);

    const unmute = () => {
        if (ref.current) ref.current.muted = false;
        setAutoMuted(false);
    };

    const startOver = () => {
        if (ref.current) ref.current.currentTime = 0;
        position.current = { time: 0, duration: position.current.duration };
        watchHistory.remove(video.videoId);
        setShowResumed(false);
    };

    return (
        <div className="flex flex-col gap-3">
            <div
                ref={setContainer}
                className="group/player relative aspect-video w-full overflow-hidden bg-black sm:rounded-xl [&:fullscreen]:rounded-none"
            >
                <video
                    ref={ref}
                    playsInline
                    poster={video.posterUrl ?? undefined}
                    className="size-full cursor-pointer"
                    // Click toggles play like YouTube; double-click toggles full screen.
                    onClick={(e) => {
                        const el = e.currentTarget;
                        if (el.paused || el.ended) void el.play().catch(() => {});
                        else el.pause();
                    }}
                    onDoubleClick={() => {
                        if (document.fullscreenElement) void document.exitFullscreen();
                        else void container?.requestFullscreen?.();
                    }}
                    onVolumeChange={(e) => !e.currentTarget.muted && setAutoMuted(false)}
                    onTimeUpdate={(e) => {
                        track(e.currentTarget);
                        countView(e.currentTarget);
                        const t = e.currentTarget.currentTime;
                        if (Math.abs(t - lastSaved.current) >= SAVE_EVERY_SEC) {
                            lastSaved.current = t;
                            save();
                        }
                    }}
                    onPause={(e) => {
                        track(e.currentTarget);
                        save();
                    }}
                    onSeeked={(e) => {
                        track(e.currentTarget);
                        save();
                    }}
                    onEnded={(e) => {
                        track(e.currentTarget);
                        save();
                    }}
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
                <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                    {/* The browser blocked sound (page opened directly, no click yet). */}
                    {autoMuted && !error && (
                        <button
                            type="button"
                            onClick={unmute}
                            className="flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-sm font-medium text-white hover:bg-black/85"
                        >
                            <VolumeX className="size-4" /> Tap to unmute
                        </button>
                    )}
                    {showResumed && resume && !error && (
                        <span className="flex items-center gap-2 rounded-full bg-black/70 py-1 pl-3 pr-1 text-sm text-white">
                            Resumed at {formatClock(resume.at)}
                            <button
                                type="button"
                                onClick={startOver}
                                className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-medium hover:bg-white/25"
                            >
                                <RotateCcw className="size-3.5" /> Start over
                            </button>
                        </span>
                    )}
                </div>
                {!error && (
                    <PlayerControls
                        videoRef={ref}
                        container={container}
                        qualities={qualities}
                        selectedQuality={selected}
                        onChooseQuality={chooseQuality}
                        playingLabel={playingLabel}
                        thumbnailsPath={video.thumbnailsVtt}
                        token={token}
                    />
                )}
            </div>
        </div>
    );
}

function Description({ text }: { text: string }) {
    const [expanded, setExpanded] = useState(false);
    if (!text) return null;
    const long = text.length > 280 || text.split("\n").length > 4;
    return (
        <div className="mt-4 rounded-xl bg-muted p-3 text-sm">
            <p className={cn("whitespace-pre-wrap break-words", !expanded && long && "line-clamp-4")}>{text}</p>
            {long && (
                <button type="button" onClick={() => setExpanded(!expanded)} className="mt-1 font-medium">
                    {expanded ? "Show less" : "Show more"}
                </button>
            )}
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
    const [editing, setEditing] = useState(false);
    const { data, status, error } = useQuery(videoQuery(videoId));
    const video = data?.video;
    const visibility = video && video.visibility !== "public" ? VISIBILITY_META[video.visibility] : null;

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
                        <Player key={video.videoId} video={video} token={data.token} />
                        <h1 className="mt-3 text-xl font-semibold leading-snug break-words">{video.title}</h1>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                            <Avatar className="size-10">
                                <AvatarFallback className="text-sm font-medium">
                                    {uploaderInitials(video)}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex flex-col">
                                <span className="font-medium">{uploaderLabel(video)}</span>
                                <span className="text-sm text-muted-foreground">
                                    {[
                                        formatViews(video.viewCount),
                                        video.createdAt && formatTimeAgo(video.createdAt),
                                        formatBytes(video.size, 1),
                                    ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </div>
                            <div className="ml-auto flex items-center gap-2">
                                <LikeButton videoId={video.videoId} />
                                {visibility && (
                                    <Badge variant="secondary" title={visibility.hint}>
                                        <visibility.icon className="size-3" />
                                        {visibility.label}
                                    </Badge>
                                )}
                                {video.canEdit && (
                                    <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                                        <Pencil /> Edit details
                                    </Button>
                                )}
                            </div>
                        </div>
                        <Description text={video.description} />
                        {video.canEdit && (
                            <VideoDetailsDialog
                                uploadId={video.videoId}
                                token={data.token}
                                open={editing}
                                onOpenChange={setEditing}
                            />
                        )}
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
