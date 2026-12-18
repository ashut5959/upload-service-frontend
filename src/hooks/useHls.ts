import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import Hls, { type HlsConfig, type Level } from "hls.js";
import { getAccessToken } from "@/auth/session";
import { API_BASE, UPLOAD_TOKEN_HEADER } from "@/services/upload.api";
import { getClientSettings } from "@/settings/clientSettings";

export type Quality = { index: number; label: string };

export const AUTO_QUALITY = -1;

export const HLS_SUPPORTED = Hls.isSupported();

export interface UseHlsOptions {
    // Upload token for the owner-only /uploads/:id/hls route. Without it the
    // source must be public (/videos/:id/hls).
    token?: string;
    // Send the signed-in user's access token with playlist requests: a private
    // video watched by its uploader from a browser without the upload token.
    auth?: boolean;
    // Small, cheap stream for hover previews: lowest rendition, short buffer.
    preview?: boolean;
    autoPlay?: boolean; // default: the "Autoplay" setting (previews always play)
    // Seconds to start from (e.g. where the hover preview stopped).
    startAt?: number;
}

function levelLabel(level: Level) {
    return level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`;
}

// Starts playback; if the browser refuses sound without a user gesture, retries muted.
async function playWithFallback(el: HTMLVideoElement, onMutedFallback?: () => void) {
    try {
        await el.play();
    } catch (err) {
        if (err instanceof DOMException && err.name === "NotAllowedError" && !el.muted) {
            el.muted = true;
            onMutedFallback?.();
            await el.play().catch(() => {});
        }
    }
}

function errorMessage(status: number | undefined, details: string) {
    if (status === 401 || status === 403) return "Not allowed to play this video.";
    if (status === 404) return "This video no longer exists.";
    if (status === 409) return "The video is not ready yet.";
    return `Playback failed: ${details}`;
}

export function useHls(videoRef: RefObject<HTMLVideoElement | null>, src: string | null, opts: UseHlsOptions = {}) {
    const { token, auth = false, preview = false, startAt } = opts;
    const autoPlay = opts.autoPlay ?? (preview || getClientSettings().autoplay);
    const hlsRef = useRef<Hls | null>(null);
    const [qualities, setQualities] = useState<Quality[]>([]);
    const [selected, setSelected] = useState(AUTO_QUALITY);
    const [playingLabel, setPlayingLabel] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    // True when autoplay with sound was blocked and the video fell back to muted.
    const [autoMuted, setAutoMuted] = useState(false);

    useEffect(() => {
        const el = videoRef.current;
        if (!el || !src) return;

        setError(null);
        setLoading(true);
        setQualities([]);
        setSelected(AUTO_QUALITY);
        setPlayingLabel(null);
        setAutoMuted(false);

        const start = () => {
            if (startAt && startAt > 0) el.currentTime = startAt;
            if (autoPlay) void playWithFallback(el, () => setAutoMuted(true));
        };

        if (!HLS_SUPPORTED) {
            // iOS Safari: native HLS works for public playlists, but it cannot
            // send the upload token or access token headers.
            if (!token && !auth && el.canPlayType("application/vnd.apple.mpegurl")) {
                const onLoaded = () => {
                    setLoading(false);
                    start();
                };
                const onError = () => {
                    setLoading(false);
                    setError("Playback failed.");
                };
                el.addEventListener("loadedmetadata", onLoaded, { once: true });
                el.addEventListener("error", onError, { once: true });
                el.src = src;
                return () => {
                    el.removeEventListener("loadedmetadata", onLoaded);
                    el.removeEventListener("error", onError);
                    el.removeAttribute("src");
                    el.load();
                };
            }
            setLoading(false);
            setError("This browser cannot play the stream (Media Source Extensions are not available).");
            return;
        }

        const config: Partial<HlsConfig> = {
            startPosition: startAt && startAt > 0 ? startAt : -1,
            ...(preview && {
                startLevel: 0, // levels are sorted by bitrate: 0 is the smallest
                capLevelToPlayerSize: true,
                maxBufferLength: 8,
                maxMaxBufferLength: 15,
                backBufferLength: 0,
            }),
            ...((token || auth) && {
                // Playlists come from our API and need the owner's credentials. Segments
                // are presigned storage URLs: a custom header would break their signature
                // check / CORS preflight, so only API requests get them. The access token
                // is fetched per request: it is short-lived, and a quality switch loads a
                // new playlist long after the start.
                xhrSetup: async (xhr: XMLHttpRequest, url: string) => {
                    if (!url.startsWith(API_BASE)) return;
                    const bearer = auth ? await getAccessToken() : null;
                    xhr.open("GET", url, true);
                    if (token) xhr.setRequestHeader(UPLOAD_TOKEN_HEADER, token);
                    if (bearer) xhr.setRequestHeader("Authorization", `Bearer ${bearer}`);
                },
            }),
        };

        const hls = new Hls(config);
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
            setQualities(
                data.levels
                    .map((level, index) => ({ index, label: levelLabel(level), height: level.height }))
                    .sort((a, b) => b.height - a.height)
                    .map(({ index, label }) => ({ index, label }))
            );
            setLoading(false);

            // "Default quality" setting: lock to that height, or the tallest
            // one below it. Previews stay on the smallest level.
            const preferred = getClientSettings().playerQuality;
            if (!preview && preferred !== "auto") {
                const target = Number(preferred);
                const fit = data.levels
                    .map((level, index) => ({ index, height: level.height }))
                    .filter((l) => l.height && l.height <= target)
                    .sort((a, b) => b.height - a.height)[0];
                if (fit) {
                    hls.currentLevel = fit.index;
                    setSelected(fit.index);
                }
            }

            if (autoPlay) void playWithFallback(el, () => setAutoMuted(true));
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
            const level = hls.levels[data.level];
            setPlayingLabel(level ? levelLabel(level) : null);
        });

        hls.on(Hls.Events.ERROR, (_e, data) => {
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                hls.recoverMediaError();
                return;
            }
            setError(errorMessage(data.response?.code, data.details));
            setLoading(false);
            hls.destroy();
            hlsRef.current = null;
        });

        hls.loadSource(src);
        hls.attachMedia(el);

        return () => {
            hls.destroy();
            hlsRef.current = null;
        };
        // startAt is only read when the source loads; changing it later must not reload.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [videoRef, src, token, auth, preview, autoPlay]);

    const chooseQuality = useCallback((index: number) => {
        setSelected(index);
        // currentLevel switches right away (flushes the buffer); -1 hands control back to ABR
        if (hlsRef.current) hlsRef.current.currentLevel = index;
    }, []);

    return { qualities, selected, chooseQuality, playingLabel, error, loading, autoMuted, setAutoMuted };
}
