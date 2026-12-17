import { useEffect, useRef, useState } from "react";
import Hls, { type Level } from "hls.js";
import { AlertCircle, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { API_BASE, UPLOAD_TOKEN_HEADER, hlsMasterUrl } from "@/services/upload.api";

export type PlayableVideo = { uploadId: string; uploadToken: string; fileName: string; posterUrl?: string | null };

type Quality = { index: number; label: string };

const AUTO = -1;

// Native HLS (iOS Safari) cannot attach the token header to playlist requests,
// so playback needs Media Source Extensions via hls.js.
const HLS_SUPPORTED = Hls.isSupported();
const UNSUPPORTED = "This browser cannot play the stream (Media Source Extensions are not available).";

function levelLabel(level: Level) {
    return level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`;
}

function HlsPlayer({ video }: { video: PlayableVideo }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    const [qualities, setQualities] = useState<Quality[]>([]);
    const [selected, setSelected] = useState(AUTO);
    const [playing, setPlaying] = useState<string | null>(null); // label of the level being shown
    const [error, setError] = useState<string | null>(HLS_SUPPORTED ? null : UNSUPPORTED);
    const [loading, setLoading] = useState(HLS_SUPPORTED);

    useEffect(() => {
        const el = videoRef.current;
        if (!el || !HLS_SUPPORTED) return;

        const hls = new Hls({
            // Playlists come from our API and need the upload token. Segments are
            // presigned S3 URLs: sending them a custom header would break the signature
            // check / CORS preflight, so only API requests get it.
            xhrSetup: (xhr, url) => {
                if (!url.startsWith(API_BASE)) return;
                xhr.open("GET", url, true);
                xhr.setRequestHeader(UPLOAD_TOKEN_HEADER, video.uploadToken);
            },
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
            setQualities(
                data.levels
                    .map((level, index) => ({ index, label: levelLabel(level), height: level.height }))
                    .sort((a, b) => b.height - a.height)
                    .map(({ index, label }) => ({ index, label }))
            );
            setLoading(false);
            el.play().catch(() => {
                /* autoplay blocked: the user presses play */
            });
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
            const level = hls.levels[data.level];
            setPlaying(level ? levelLabel(level) : null);
        });

        hls.on(Hls.Events.ERROR, (_e, data) => {
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                hls.recoverMediaError();
                return;
            }
            const status = data.response?.code;
            setError(
                status === 401 || status === 403
                    ? "Not allowed to play this video (upload token rejected)."
                    : status === 409
                      ? "The video is not ready yet."
                      : `Playback failed: ${data.details}`
            );
            setLoading(false);
            hls.destroy();
        });

        hls.loadSource(hlsMasterUrl(video.uploadId));
        hls.attachMedia(el);

        return () => {
            hls.destroy();
            hlsRef.current = null;
        };
    }, [video.uploadId, video.uploadToken]);

    const choose = (index: number) => {
        setSelected(index);
        const hls = hlsRef.current;
        // currentLevel switches right away (flushes the buffer); -1 hands control back to ABR
        if (hls) hls.currentLevel = index;
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
                <video ref={videoRef} controls playsInline poster={video.posterUrl ?? undefined} className="size-full" />
                {loading && !error && (
                    <div className="absolute inset-0 flex items-center justify-center text-white/80">
                        <Loader2 className="size-8 animate-spin" />
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white">
                        <AlertCircle className="size-6 text-red-400" />
                        {error}
                    </div>
                )}
            </div>

            {qualities.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Quality</span>
                    {[{ index: AUTO, label: "Auto" }, ...qualities].map((q) => (
                        <button
                            key={q.index}
                            type="button"
                            onClick={() => choose(q.index)}
                            aria-pressed={selected === q.index}
                            className={cn(
                                "rounded-md border px-2.5 py-1 font-medium tabular-nums transition-colors",
                                selected === q.index
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "hover:bg-muted"
                            )}
                        >
                            {q.label}
                        </button>
                    ))}
                    {playing && (
                        <span className="ml-auto text-muted-foreground tabular-nums">Now playing {playing}</span>
                    )}
                </div>
            )}
        </div>
    );
}

export function VideoPlayerDialog({ video, onClose }: { video: PlayableVideo | null; onClose: () => void }) {
    return (
        <Dialog open={!!video} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-3xl">
                {video && (
                    <>
                        <DialogHeader>
                            <DialogTitle title={video.fileName}>{video.fileName}</DialogTitle>
                            <DialogDescription>Adaptive HLS stream</DialogDescription>
                        </DialogHeader>
                        {/* keyed so switching videos builds a fresh player */}
                        <HlsPlayer key={video.uploadId} video={video} />
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
