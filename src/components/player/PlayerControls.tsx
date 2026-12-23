import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { Loader2, Maximize, Minimize, Pause, Play, Settings, Volume1, Volume2, VolumeX } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AUTO_QUALITY, type Quality } from "@/hooks/useHls";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";
import { cueAt, useThumbnails } from "./thumbnails";

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SEEK_STEP = 5;
const JUMP_STEP = 10;
const HIDE_AFTER_MS = 2500;
// Short stalls don't flash a spinner.
const SPINNER_DELAY_MS = 250;

// Mirrors the <video> element's state into React.
function useMediaState(videoRef: RefObject<HTMLVideoElement | null>) {
    const [s, setS] = useState({
        paused: true,
        time: 0,
        duration: 0,
        buffered: 0,
        volume: 1,
        muted: false,
        rate: 1,
        // Playing but without enough data to continue (buffering, or seeking to an unloaded spot).
        waiting: false,
    });

    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        const read = () => {
            const b = el.buffered;
            let buffered = 0;
            for (let i = 0; i < b.length; i++) {
                if (b.start(i) <= el.currentTime + 0.5) buffered = Math.max(buffered, b.end(i));
            }
            setS({
                paused: el.paused,
                time: el.currentTime,
                duration: Number.isFinite(el.duration) ? el.duration : 0,
                buffered,
                volume: el.volume,
                muted: el.muted,
                rate: el.playbackRate,
                waiting: !el.paused && !el.ended && (el.seeking || el.readyState < el.HAVE_FUTURE_DATA),
            });
        };
        const events = [
            "play",
            "pause",
            "timeupdate",
            "durationchange",
            "progress",
            "volumechange",
            "ratechange",
            "seeking",
            "seeked",
            "waiting",
            "playing",
            "canplay",
            "loadedmetadata",
            "emptied",
            "ended",
        ];
        events.forEach((e) => el.addEventListener(e, read));
        read();
        return () => events.forEach((e) => el.removeEventListener(e, read));
    }, [videoRef]);

    return s;
}

function useFullscreen(container: HTMLElement | null) {
    const [isFull, setIsFull] = useState(false);
    useEffect(() => {
        const on = () => setIsFull(!!container && document.fullscreenElement === container);
        document.addEventListener("fullscreenchange", on);
        return () => document.removeEventListener("fullscreenchange", on);
    }, [container]);
    const toggle = useCallback(() => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void container?.requestFullscreen?.();
    }, [container]);
    return { isFull, toggle };
}

// Typing in a form field, or another dialog/menu is open: keys aren't for the
// player. A dialog the player itself sits in (the upload page's) doesn't count.
function keyIsForSomethingElse(target: EventTarget | null, container: HTMLElement | null) {
    const el = target as HTMLElement | null;
    if (!el) return false;
    if (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return true;
    const overlay = el.closest("[role=dialog], [role=menu]");
    return !!overlay && !(overlay.getAttribute("role") === "dialog" && container && overlay.contains(container));
}

// true once value has stayed true for delayMs; false at once.
function useDelayedTrue(value: boolean, delayMs: number) {
    const [shown, setShown] = useState(false);
    useEffect(() => {
        if (!value) return;
        const t = window.setTimeout(() => setShown(true), delayMs);
        return () => {
            window.clearTimeout(t);
            setShown(false);
        };
    }, [value, delayMs]);
    return value && shown;
}

function SeekBar({
    videoRef,
    time,
    duration,
    buffered,
    thumbnailsPath,
    token,
    onScrubbing,
}: {
    videoRef: RefObject<HTMLVideoElement | null>;
    time: number;
    duration: number;
    buffered: number;
    thumbnailsPath: string | null;
    token?: string;
    onScrubbing: (scrubbing: boolean) => void;
}) {
    const barRef = useRef<HTMLDivElement>(null);
    const [hover, setHover] = useState<{ time: number; x: number; width: number } | null>(null);
    const [dragTime, setDragTime] = useState<number | null>(null);
    const [wantThumbs, setWantThumbs] = useState(false);
    const { data: cues } = useThumbnails(thumbnailsPath, token, wantThumbs);

    const timeAt = (clientX: number) => {
        const r = barRef.current!.getBoundingClientRect();
        const x = Math.min(Math.max(clientX - r.left, 0), r.width);
        return { time: duration ? (x / r.width) * duration : 0, x, width: r.width };
    };

    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (!duration) return;
        setWantThumbs(true);
        const at = timeAt(e.clientX);
        setHover(at);
        if (dragTime !== null) setDragTime(at.time);
    };

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (!duration || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = timeAt(e.clientX);
        setDragTime(at.time);
        setHover(at);
        onScrubbing(true);
    };

    const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
        if (dragTime === null) return;
        e.currentTarget.releasePointerCapture(e.pointerId);
        const el = videoRef.current;
        if (el) el.currentTime = timeAt(e.clientX).time;
        setDragTime(null);
        onScrubbing(false);
        if (e.pointerType !== "mouse") setHover(null);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        const el = videoRef.current;
        if (!el || !duration) return;
        const step = { ArrowLeft: -SEEK_STEP, ArrowRight: SEEK_STEP, PageDown: -JUMP_STEP, PageUp: JUMP_STEP }[e.key];
        if (step !== undefined) el.currentTime = Math.min(Math.max(el.currentTime + step, 0), duration);
        else if (e.key === "Home") el.currentTime = 0;
        else if (e.key === "End") el.currentTime = duration;
        else return;
        e.preventDefault();
        e.stopPropagation();
    };

    const shown = dragTime ?? time;
    const pct = (t: number) => (duration ? `${(Math.min(t, duration) / duration) * 100}%` : "0%");
    const cue = hover && cues ? cueAt(cues, hover.time) : null;
    // Keep the preview inside the bar.
    const previewW = cue ? cue.w : 64;
    const previewLeft = hover ? Math.min(Math.max(hover.x - previewW / 2, 0), Math.max(0, hover.width - previewW)) : 0;

    return (
        <div
            ref={barRef}
            role="slider"
            tabIndex={0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(shown)}
            aria-valuetext={`${formatClock(shown)} of ${formatClock(duration)}`}
            className="group/seek relative flex h-4 cursor-pointer touch-none items-center outline-none"
            onPointerMove={onPointerMove}
            onPointerLeave={() => dragTime === null && setHover(null)}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
        >
            {hover && (
                <div
                    className="pointer-events-none absolute bottom-5 flex flex-col items-center gap-1"
                    style={{ left: previewLeft, width: previewW }}
                >
                    {cue && (
                        <div
                            className="overflow-hidden rounded-md border-2 border-white bg-black shadow-lg"
                            style={{
                                width: cue.w,
                                height: cue.h,
                                backgroundImage: `url("${cue.url}")`,
                                backgroundPosition: `-${cue.x}px -${cue.y}px`,
                                backgroundRepeat: "no-repeat",
                            }}
                        />
                    )}
                    <span className="rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
                        {formatClock(hover.time)}
                    </span>
                </div>
            )}
            <div className="relative h-1 w-full rounded-full bg-white/25 transition-[height] group-hover/seek:h-1.5 group-focus-visible/seek:h-1.5">
                <div className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: pct(buffered) }} />
                {hover && <div className="absolute inset-y-0 left-0 rounded-full bg-white/30" style={{ width: pct(hover.time) }} />}
                <div className="absolute inset-y-0 left-0 rounded-full bg-red-600" style={{ width: pct(shown) }} />
                <div
                    className={cn(
                        "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 transition-transform",
                        dragTime !== null ? "scale-100" : "scale-0 group-hover/seek:scale-100 group-focus-visible/seek:scale-100"
                    )}
                    style={{ left: pct(shown) }}
                />
            </div>
        </div>
    );
}

const iconButton =
    "flex size-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white";

// YouTube-style controls laid over a <video> rendered without `controls`.
// Also owns the keyboard shortcuts while mounted.
export function PlayerControls({
    videoRef,
    container,
    qualities,
    selectedQuality,
    onChooseQuality,
    playingLabel,
    thumbnailsPath,
    token,
    loading = false,
}: {
    videoRef: RefObject<HTMLVideoElement | null>;
    // The player box: full screen target, menu portal, and where pointer
    // activity shows the controls. Must be positioned (relative).
    container: HTMLDivElement | null;
    qualities: Quality[];
    selectedQuality: number;
    onChooseQuality: (index: number) => void;
    playingLabel: string | null;
    thumbnailsPath: string | null;
    token?: string;
    // The stream is still loading (useHls): show the spinner.
    loading?: boolean;
}) {
    const media = useMediaState(videoRef);
    const { isFull, toggle: toggleFullscreen } = useFullscreen(container);
    const [active, setActive] = useState(true);
    const [menuOpen, setMenuOpen] = useState(false);
    const [scrubbing, setScrubbing] = useState(false);
    // Last input was a finger: taps show/hide the controls instead of pausing,
    // and a big play button appears in the middle (YouTube mobile).
    const [touch, setTouch] = useState(false);
    const pointerType = useRef("mouse");
    const hideTimer = useRef<number | undefined>(undefined);

    const togglePlay = useCallback(() => {
        const el = videoRef.current;
        if (!el) return;
        if (el.paused || el.ended) void el.play().catch(() => {});
        else el.pause();
    }, [videoRef]);

    const toggleMute = useCallback(() => {
        const el = videoRef.current;
        if (!el) return;
        el.muted = !el.muted;
        if (!el.muted && el.volume === 0) el.volume = 0.5;
    }, [videoRef]);

    // Show controls on any pointer activity; hide again after a while if playing.
    const poke = useCallback(() => {
        setActive(true);
        window.clearTimeout(hideTimer.current);
        hideTimer.current = window.setTimeout(() => setActive(false), HIDE_AFTER_MS);
    }, []);

    // Mouse/pen activity over the player shows the controls. Touch is handled by
    // the tap layer: a finger also fires pointerdown/leave on every tap, which
    // would show and hide them regardless of what the tap meant.
    useEffect(() => {
        const box = container;
        if (!box) return;
        const pointerActivity = (e: globalThis.PointerEvent) => {
            pointerType.current = e.pointerType;
            if (e.pointerType === "touch") return;
            setTouch(false);
            poke();
        };
        const leave = (e: globalThis.PointerEvent) => {
            if (e.pointerType === "touch") return;
            window.clearTimeout(hideTimer.current);
            setActive(false);
        };
        box.addEventListener("pointermove", pointerActivity);
        box.addEventListener("pointerdown", pointerActivity);
        box.addEventListener("pointerleave", leave);
        return () => {
            box.removeEventListener("pointermove", pointerActivity);
            box.removeEventListener("pointerdown", pointerActivity);
            box.removeEventListener("pointerleave", leave);
            window.clearTimeout(hideTimer.current);
        };
    }, [container, poke]);

    // Playback starting (or resuming) also starts the hide timer, so the
    // controls go away on their own without any pointer activity first.
    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        el.addEventListener("play", poke);
        return () => el.removeEventListener("play", poke);
    }, [videoRef, poke]);

    // Keyboard shortcuts (YouTube's): k/space, j/l, ←/→, ↑/↓, m, f, 0–9, < >.
    useEffect(() => {
        const onKey = (e: globalThis.KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey || keyIsForSomethingElse(e.target, container)) return;
            const el = videoRef.current;
            if (!el) return;
            const seek = (to: number) => {
                el.currentTime = Math.min(Math.max(to, 0), Number.isFinite(el.duration) ? el.duration : to);
            };
            const target = e.target as HTMLElement | null;
            const onButton = target?.tagName === "BUTTON" || target?.getAttribute("role") === "slider";

            switch (e.key) {
                case " ":
                    if (onButton) return; // let the focused button / slider handle it
                    togglePlay();
                    break;
                case "k":
                case "K":
                    togglePlay();
                    break;
                case "j":
                case "J":
                    seek(el.currentTime - JUMP_STEP);
                    break;
                case "l":
                case "L":
                    seek(el.currentTime + JUMP_STEP);
                    break;
                case "ArrowLeft":
                    if (onButton) return;
                    seek(el.currentTime - SEEK_STEP);
                    break;
                case "ArrowRight":
                    if (onButton) return;
                    seek(el.currentTime + SEEK_STEP);
                    break;
                case "ArrowUp":
                    el.muted = false;
                    el.volume = Math.min(1, Math.round((el.volume + 0.05) * 100) / 100);
                    break;
                case "ArrowDown":
                    el.volume = Math.max(0, Math.round((el.volume - 0.05) * 100) / 100);
                    break;
                case "m":
                case "M":
                    toggleMute();
                    break;
                case "f":
                case "F":
                    toggleFullscreen();
                    break;
                case "<":
                case ">": {
                    const i = SPEEDS.indexOf(el.playbackRate);
                    const next = SPEEDS[Math.min(Math.max((i < 0 ? 3 : i) + (e.key === ">" ? 1 : -1), 0), SPEEDS.length - 1)]!;
                    el.playbackRate = next;
                    break;
                }
                default:
                    if (/^[0-9]$/.test(e.key) && Number.isFinite(el.duration)) seek((Number(e.key) / 10) * el.duration);
                    else return;
            }
            e.preventDefault();
            poke();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [videoRef, container, togglePlay, toggleMute, toggleFullscreen, poke]);

    const visible = active || media.paused || menuOpen || scrubbing;
    const spinner = useDelayedTrue(loading || media.waiting, SPINNER_DELAY_MS);

    // A click or tap on the picture. Mouse: play/pause (YouTube). Touch: show
    // the controls if hidden, hide them if shown; play/pause is the big button.
    const onSurfaceClick = () => {
        if (pointerType.current !== "touch") {
            togglePlay();
            return;
        }
        setTouch(true);
        if (visible && !media.paused) {
            window.clearTimeout(hideTimer.current);
            setActive(false);
        } else {
            poke();
        }
    };
    const effectiveVolume = media.muted ? 0 : media.volume;
    const VolumeIcon = effectiveVolume === 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2;
    const qualityLabel =
        selectedQuality === AUTO_QUALITY
            ? `Auto${playingLabel ? ` (${playingLabel})` : ""}`
            : (qualities.find((q) => q.index === selectedQuality)?.label ?? "Auto");

    return (
        <>
            {/* The picture's click/tap target, under the bar. The cursor hides with the controls. */}
            <div
                aria-hidden="true"
                className={cn("absolute inset-0 z-[1]", visible ? "cursor-pointer" : "cursor-none")}
                onClick={onSurfaceClick}
                onDoubleClick={() => pointerType.current !== "touch" && toggleFullscreen()}
            />
            {spinner && (
                <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center" role="status" aria-label="Loading">
                    <Loader2 className="size-12 animate-spin text-white/90 drop-shadow" />
                </div>
            )}
            {/* Above the bar (z-10): on a small player the bar's gradient padding reaches the middle. */}
            {touch && visible && !spinner && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        togglePlay();
                        poke();
                    }}
                    aria-label={media.paused ? "Play" : "Pause"}
                    className="absolute top-1/2 left-1/2 z-[11] flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
                >
                    {media.paused ? <Play className="size-8 translate-x-0.5 fill-white" /> : <Pause className="size-8 fill-white" />}
                </button>
            )}
            <div
                className={cn(
                    "absolute inset-x-0 bottom-0 z-10 flex flex-col gap-1 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2 pt-10 transition-opacity duration-200",
                    visible ? "opacity-100" : "pointer-events-none opacity-0"
                )}
                // Clicks here must not reach the picture's click-to-pause.
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                // Touching the bar keeps it up (the container ignores touches).
                onPointerDown={(e) => e.pointerType === "touch" && poke()}
            >
                <SeekBar
                    videoRef={videoRef}
                    time={media.time}
                    duration={media.duration}
                    buffered={media.buffered}
                    thumbnailsPath={thumbnailsPath}
                    token={token}
                    onScrubbing={setScrubbing}
                />
                <div className="flex items-center gap-1 text-white">
                    <button type="button" className={iconButton} onClick={togglePlay} aria-label={media.paused ? "Play (k)" : "Pause (k)"}>
                        {media.paused ? <Play className="size-5 fill-white" /> : <Pause className="size-5 fill-white" />}
                    </button>

                    <div className="group/vol flex items-center">
                        <button type="button" className={iconButton} onClick={toggleMute} aria-label={media.muted ? "Unmute (m)" : "Mute (m)"}>
                            <VolumeIcon className="size-5" />
                        </button>
                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={effectiveVolume}
                            aria-label="Volume"
                            onChange={(e) => {
                                const el = videoRef.current;
                                if (!el) return;
                                el.volume = Number(e.target.value);
                                el.muted = el.volume === 0;
                            }}
                            className="h-1 w-0 cursor-pointer accent-white opacity-0 transition-all duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:w-20 focus-visible:opacity-100"
                        />
                    </div>

                    <span className="ml-2 text-sm tabular-nums">
                        {formatClock(media.time)} / {formatClock(media.duration)}
                    </span>

                    <div className="ml-auto flex items-center gap-1">
                        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
                            <DropdownMenuTrigger asChild>
                                <button type="button" className={iconButton} aria-label="Settings">
                                    <Settings className={cn("size-5 transition-transform", menuOpen && "rotate-45")} />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                side="top"
                                align="end"
                                container={container}
                                className="w-56"
                            >
                                <DropdownMenuLabel className="flex justify-between">
                                    Playback speed
                                    <span className="font-normal text-muted-foreground">{media.rate === 1 ? "Normal" : `${media.rate}×`}</span>
                                </DropdownMenuLabel>
                                <div className="grid grid-cols-4 gap-1 px-1 pb-1">
                                    {SPEEDS.map((r) => (
                                        <button
                                            key={r}
                                            type="button"
                                            onClick={() => {
                                                if (videoRef.current) videoRef.current.playbackRate = r;
                                            }}
                                            className={cn(
                                                "rounded-md py-1 text-xs tabular-nums hover:bg-muted",
                                                media.rate === r && "bg-primary text-primary-foreground hover:bg-primary"
                                            )}
                                        >
                                            {r === 1 ? "1×" : `${r}×`}
                                        </button>
                                    ))}
                                </div>
                                {qualities.length > 0 && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuLabel className="flex justify-between">
                                            Quality
                                            <span className="font-normal text-muted-foreground">{qualityLabel}</span>
                                        </DropdownMenuLabel>
                                        <DropdownMenuRadioGroup
                                            value={String(selectedQuality)}
                                            onValueChange={(v) => onChooseQuality(Number(v))}
                                        >
                                            {[{ index: AUTO_QUALITY, label: "Auto" }, ...qualities].map((q) => (
                                                <DropdownMenuRadioItem key={q.index} value={String(q.index)}>
                                                    {q.label}
                                                    {q.index === AUTO_QUALITY && playingLabel && (
                                                        <span className="ml-auto text-xs text-muted-foreground">{playingLabel}</span>
                                                    )}
                                                </DropdownMenuRadioItem>
                                            ))}
                                        </DropdownMenuRadioGroup>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <button type="button" className={iconButton} onClick={toggleFullscreen} aria-label={isFull ? "Exit full screen (f)" : "Full screen (f)"}>
                            {isFull ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}
