import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/auth/session";
import { API_BASE, UPLOAD_TOKEN_HEADER } from "@/services/upload.api";

// Seek-bar thumbnails: a WebVTT file whose cues point at tiles in sprite
// sheets, e.g.
//   00:00:10.000 --> 00:00:20.000
//   https://…/sprite_001.jpg?X-Amz-…#xywh=160,0,160,90

export interface ThumbnailCue {
    start: number;
    end: number;
    url: string;
    x: number;
    y: number;
    w: number;
    h: number;
}

function parseTime(t: string) {
    // hh:mm:ss.mmm or mm:ss.mmm
    const parts = t.trim().split(":").map(Number);
    return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function parseThumbnailVtt(text: string, baseUrl: string): ThumbnailCue[] {
    const cues: ThumbnailCue[] = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const timing = /^([\d:.]+)\s+-->\s+([\d:.]+)/.exec(lines[i]!);
        if (!timing) continue;
        const target = lines[i + 1]?.trim();
        const m = target && /^(.*)#xywh=(\d+),(\d+),(\d+),(\d+)$/.exec(target);
        if (!m) continue;
        cues.push({
            start: parseTime(timing[1]!),
            end: parseTime(timing[2]!),
            url: new URL(m[1]!, baseUrl).toString(),
            x: Number(m[2]),
            y: Number(m[3]),
            w: Number(m[4]),
            h: Number(m[5]),
        });
        i++;
    }
    return cues;
}

// The cue covering `time` (cues are sorted and contiguous): binary search.
export function cueAt(cues: ThumbnailCue[], time: number): ThumbnailCue | null {
    let lo = 0;
    let hi = cues.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const c = cues[mid]!;
        if (time < c.start) hi = mid - 1;
        else if (time >= c.end) lo = mid + 1;
        else return c;
    }
    // Past the last cue (rounding at the very end): show the last tile.
    return cues.length && time >= cues[cues.length - 1]!.end ? cues[cues.length - 1]! : null;
}

// Loaded only once the viewer first hovers the seek bar (`enabled`).
export function useThumbnails(path: string | null, token: string | undefined, enabled: boolean) {
    return useQuery({
        queryKey: ["video-thumbnails", path],
        enabled: enabled && !!path,
        // Sprite URLs are presigned for hours; refresh well before that.
        staleTime: 60 * 60 * 1000,
        retry: 1,
        queryFn: async ({ signal }) => {
            const url = `${API_BASE}${path}`;
            // The upload token if we have it; otherwise authFetch adds the access
            // token when signed in (a private video watched by its uploader).
            const res = token
                ? await fetch(url, { signal, headers: { [UPLOAD_TOKEN_HEADER]: token } })
                : await authFetch(url, { signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const cues = parseThumbnailVtt(await res.text(), url);
            // Warm the browser cache so the first tiles don't flash in.
            [...new Set(cues.map((c) => c.url))].slice(0, 3).forEach((u) => (new Image().src = u));
            return cues;
        },
    });
}
