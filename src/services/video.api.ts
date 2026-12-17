import { API_BASE, HttpError } from "@/services/upload.api";

// Public, read-only video feed (upload-service /videos). No token needed:
// every transcoded, non-deleted video is listed.

export interface Video {
    videoId: string;
    title: string;
    filename: string;
    size: number;
    durationSec: number | null; // null for videos transcoded before durations were stored
    posterUrl: string | null; // presigned JPEG, valid a few hours
    uploadedById: string;
    createdAt: string | null;
    hlsPlaylist: string; // relative to the API
}

export interface VideoPage {
    items: Video[];
    nextCursor: string | null;
}

export const VIDEO_PAGE_SIZE = 24;

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, { signal });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as T;
}

export function listVideos(cursor?: string | null, signal?: AbortSignal) {
    const qs = new URLSearchParams({ limit: String(VIDEO_PAGE_SIZE) });
    if (cursor) qs.set("cursor", cursor);
    return getJson<VideoPage>(`/videos?${qs}`, signal);
}

export function getVideo(videoId: string, signal?: AbortSignal) {
    return getJson<Video>(`/videos/${videoId}`, signal);
}

export const videoHlsUrl = (videoId: string) => `${API_BASE}/videos/${videoId}/hls/master.m3u8`;
