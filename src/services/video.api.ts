import { API_BASE, HttpError, UPLOAD_TOKEN_HEADER } from "@/services/upload.api";

// Video feed and watch data (upload-service /videos). The feed lists public
// videos; a single video also opens when unlisted, or private with its token.

export type VideoVisibility = "public" | "unlisted" | "private";

export interface Video {
    videoId: string;
    title: string;
    description: string;
    visibility: VideoVisibility;
    filename: string;
    size: number;
    durationSec: number | null; // null for videos transcoded before durations were stored
    posterUrl: string | null; // presigned JPEG, valid a few hours
    uploadedById: string;
    createdAt: string | null;
    hlsPlaylist: string; // relative to the API
    thumbnailsVtt: string | null; // seek-bar thumbnails (WebVTT), relative to the API
    canEdit: boolean; // the request carried this upload's token
}

export interface VideoDetailsPatch {
    title?: string;
    description?: string;
    visibility?: VideoVisibility;
}

export interface VideoPage {
    items: Video[];
    nextCursor: string | null;
}

export const VIDEO_PAGE_SIZE = 24;

async function getJson<T>(path: string, signal?: AbortSignal, token?: string): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
        signal,
        headers: token ? { [UPLOAD_TOKEN_HEADER]: token } : undefined,
    });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as T;
}

export function listVideos(cursor?: string | null, signal?: AbortSignal) {
    const qs = new URLSearchParams({ limit: String(VIDEO_PAGE_SIZE) });
    if (cursor) qs.set("cursor", cursor);
    return getJson<VideoPage>(`/videos?${qs}`, signal);
}

// With the owner's token the response says canEdit and a private video opens too.
export function getVideo(videoId: string, token?: string, signal?: AbortSignal) {
    return getJson<Video>(`/videos/${videoId}`, signal, token);
}

export async function updateVideoDetails(uploadId: string, token: string, patch: VideoDetailsPatch): Promise<Video> {
    const res = await fetch(`${API_BASE}/uploads/${uploadId}/details`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", [UPLOAD_TOKEN_HEADER]: token },
        body: JSON.stringify(patch),
    });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as Video;
}

export const videoHlsUrl = (videoId: string) => `${API_BASE}/videos/${videoId}/hls/master.m3u8`;
