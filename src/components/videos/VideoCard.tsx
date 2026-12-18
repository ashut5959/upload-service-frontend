import { useEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Film, Link2, Lock, Volume2, VolumeX } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useHls } from "@/hooks/useHls";
import { cn } from "@/lib/utils";
import { formatClock, formatTimeAgo, formatViews, uploaderInitials, uploaderLabel } from "@/lib/format";
import { useWatchEntry } from "@/lib/watchHistory";
import { videoHlsUrl, type Video } from "@/services/video.api";
import { previewStore, useIsPreviewActive, usePreviewMuted } from "./previewStore";

// Wait this long on a card before loading its stream, so sweeping the mouse
// across the grid doesn't start a dozen downloads.
const HOVER_DELAY_MS = 350;

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function DurationBadge({ seconds, className }: { seconds: number; className?: string }) {
    return (
        <span
            className={cn(
                "pointer-events-none absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1 py-px text-xs font-medium tabular-nums text-white",
                className
            )}
        >
            {formatClock(seconds)}
        </span>
    );
}

// The muted, low-resolution stream laid over the thumbnail while hovered.
function HoverPreview({ video }: { video: Video }) {
    const ref = useRef<HTMLVideoElement>(null);
    const muted = usePreviewMuted();
    const [playing, setPlaying] = useState(false);
    const [time, setTime] = useState({ current: 0, duration: video.durationSec ?? 0 });

    // Declared before useHls so the element is muted before playback starts:
    // browsers only autoplay muted video without a click.
    useEffect(() => {
        if (ref.current) ref.current.muted = muted;
    }, [muted]);

    const { error, autoMuted } = useHls(ref, videoHlsUrl(video.videoId), { preview: true });

    // Sound was blocked (no click on the page yet): show the button as muted.
    useEffect(() => {
        if (autoMuted) previewStore.setMuted(true);
    }, [autoMuted]);

    if (error) return null; // keep showing the thumbnail

    const remaining = time.duration > 0 ? time.duration - time.current : null;

    return (
        <>
            <video
                ref={ref}
                muted={muted}
                playsInline
                loop
                disablePictureInPicture
                className={cn(
                    "absolute inset-0 size-full bg-black object-cover transition-opacity duration-300",
                    playing ? "opacity-100" : "opacity-0"
                )}
                onPlaying={() => setPlaying(true)}
                onTimeUpdate={(e) => {
                    const el = e.currentTarget;
                    setTime({ current: el.currentTime, duration: el.duration || video.durationSec || 0 });
                    previewStore.saveResumeTime(video.videoId, el.currentTime);
                }}
            />
            {playing && (
                <>
                    {remaining !== null && <DurationBadge seconds={remaining} className="bottom-3" />}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/30">
                        <div
                            className="h-full bg-red-600 transition-[width] duration-200 ease-linear"
                            style={{ width: `${time.duration ? (time.current / time.duration) * 100 : 0}%` }}
                        />
                    </div>
                </>
            )}
        </>
    );
}

// Red bar along the bottom of the thumbnail: how much of it this browser has watched.
function WatchedBar({ fraction }: { fraction: number }) {
    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/40">
            <div className="h-full bg-red-600" style={{ width: `${Math.min(100, Math.max(2, fraction * 100))}%` }} />
        </div>
    );
}

export function VideoCard({ video, variant = "grid" }: { video: Video; variant?: "grid" | "compact" }) {
    const active = useIsPreviewActive(video.videoId);
    const watched = useWatchEntry(video.videoId);
    const watchedFraction = watched ? (watched.finished ? 1 : watched.position / watched.duration) : 0;
    const muted = usePreviewMuted();
    const timer = useRef<number | undefined>(undefined);
    const compact = variant === "compact";

    useEffect(() => () => window.clearTimeout(timer.current), []);

    const startSoon = () => {
        // A private video's stream needs the owner's token, which the card doesn't carry.
        if (prefersReducedMotion() || video.visibility === "private") return;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => previewStore.start(video.videoId), HOVER_DELAY_MS);
    };

    const stop = () => {
        window.clearTimeout(timer.current);
        previewStore.stop(video.videoId);
    };

    // Touch has no hover: a tap goes straight to the watch page.
    const onPointerEnter = (e: PointerEvent) => {
        if (e.pointerType === "mouse") startSoon();
    };
    const onPointerLeave = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        stop();
        previewStore.takeResumeTime(video.videoId); // left without clicking: forget the position
    };
    // Keyboard users get the preview when they tab onto a thumbnail.
    const onFocus = (e: FocusEvent<HTMLAnchorElement>) => {
        if (e.currentTarget.matches(":focus-visible")) startSoon();
    };

    const watchLink = { to: "/watch/$videoId", params: { videoId: video.videoId } } as const;

    return (
        <div
            className={cn("group flex", compact ? "flex-row gap-2" : "flex-col gap-3")}
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
        >
            <div
                className={cn(
                    "relative aspect-video shrink-0 overflow-hidden bg-muted transition-[border-radius] duration-200",
                    compact ? "w-40 rounded-lg" : "w-full rounded-xl",
                    active && !compact && "rounded-none"
                )}
            >
                <Link {...watchLink} className="absolute inset-0 block" onFocus={onFocus} onBlur={stop} aria-label={video.title}>
                    {video.posterUrl ? (
                        <img
                            src={video.posterUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover"
                        />
                    ) : (
                        <div className="flex size-full items-center justify-center text-muted-foreground">
                            <Film className="size-8" />
                        </div>
                    )}
                    {!active && video.durationSec !== null && (
                        <DurationBadge seconds={video.durationSec} className={cn(watched && "bottom-2.5")} />
                    )}
                    {!active && watched && <WatchedBar fraction={watchedFraction} />}
                    {video.visibility !== "public" && (
                        <span
                            className="pointer-events-none absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white"
                        >
                            {video.visibility === "private" ? <Lock className="size-3" /> : <Link2 className="size-3" />}
                            {video.visibility === "private" ? "Private" : "Unlisted"}
                        </span>
                    )}
                    {active && <HoverPreview video={video} />}
                </Link>

                {/* Sibling of the link, not inside it: a click here toggles sound and never navigates. */}
                {active && (
                    <button
                        type="button"
                        onClick={() => previewStore.setMuted(!muted)}
                        aria-label={muted ? "Unmute preview" : "Mute preview"}
                        aria-pressed={!muted}
                        className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
                    >
                        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                    </button>
                )}
            </div>

            <div className={cn("flex min-w-0", compact ? "flex-col gap-1" : "gap-3")}>
                {!compact && (
                    <Avatar className="size-9 shrink-0">
                        <AvatarFallback className="text-xs font-medium">
                            {uploaderInitials(video)}
                        </AvatarFallback>
                    </Avatar>
                )}
                <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                        {...watchLink}
                        title={video.title}
                        className={cn("line-clamp-2 font-medium leading-snug", compact ? "text-sm" : "text-base")}
                    >
                        {video.title}
                    </Link>
                    <span className="truncate text-xs text-muted-foreground sm:text-sm">{uploaderLabel(video)}</span>
                    <span className="text-xs text-muted-foreground sm:text-sm">
                        {[formatViews(video.viewCount), video.createdAt && formatTimeAgo(video.createdAt)]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                </div>
            </div>
        </div>
    );
}

export function VideoCardSkeleton({ variant = "grid" }: { variant?: "grid" | "compact" }) {
    const compact = variant === "compact";
    return (
        <div className={cn("flex animate-pulse", compact ? "flex-row gap-2" : "flex-col gap-3")}>
            <div className={cn("aspect-video shrink-0 bg-muted", compact ? "w-40 rounded-lg" : "w-full rounded-xl")} />
            <div className="flex flex-1 gap-3">
                {!compact && <div className="size-9 shrink-0 rounded-full bg-muted" />}
                <div className="flex flex-1 flex-col gap-2 pt-1">
                    <div className="h-4 w-11/12 rounded bg-muted" />
                    <div className="h-3 w-1/2 rounded bg-muted" />
                </div>
            </div>
        </div>
    );
}
