import { authFetch } from "@/auth/session";
import { API_BASE, HttpError, UPLOAD_TOKEN_HEADER, type ProcessingState } from "@/services/upload.api";

// Video feed, search, view counts and watch data (upload-service /videos). The feed lists public
// videos; a single video also opens when unlisted, or private for its owner:
// the upload token kept in this browser, or the signed-in uploader.

export type VideoVisibility = "public" | "unlisted" | "private";

export interface Video {
    videoId: string;
    title: string;
    description: string;
    visibility: VideoVisibility;
    viewCount: number;
    // Copy from engagement-service, up to ~30 s behind; the like button reads it live.
    likeCount: number;
    filename: string;
    size: number;
    durationSec: number | null; // null for videos transcoded before durations were stored
    posterUrl: string | null; // presigned JPEG, valid a few hours
    uploadedById: string;
    uploaderName: string | null; // display name from auth-service; null when unknown
    createdAt: string | null;
    hlsPlaylist: string; // relative to the API
    thumbnailsVtt: string | null; // seek-bar thumbnails (WebVTT), relative to the API
    canEdit: boolean; // the caller owns it (upload token, or signed in as the uploader)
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

const tokenHeader = (token?: string): Record<string, string> => (token ? { [UPLOAD_TOKEN_HEADER]: token } : {});

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, { signal });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as T;
}

// Requests where being the owner matters: the upload token if this browser
// has it, plus the access token when signed in (authFetch adds it).
async function ownerFetch(path: string, init: RequestInit & { token?: string } = {}) {
    const { token, headers, ...rest } = init;
    const res = await authFetch(`${API_BASE}${path}`, {
        ...rest,
        headers: { ...(headers as Record<string, string>), ...tokenHeader(token) },
    });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}: ${await res.text()}`);
    return res;
}

// q: search; every word must match the title, description or filename,
// exactly or with a small typo. Results come ranked by relevance. The cursor
// is opaque: pass back nextCursor as-is (a video id, or "o:<n>" for search).
// Feed order: newest first, most views ever, or recent views weighted by age.
export type VideoSort = "latest" | "popular" | "trending";

export function listVideos(cursor?: string | null, q?: string, signal?: AbortSignal, sort: VideoSort = "latest") {
    const qs = new URLSearchParams({ limit: String(VIDEO_PAGE_SIZE) });
    if (cursor) qs.set("cursor", cursor);
    if (q) qs.set("q", q);
    // Search results are ranked by relevance; the server ignores sort then.
    if (sort !== "latest") qs.set("sort", sort);
    return getJson<VideoPage>(`/videos?${qs}`, signal);
}

// "My videos": a video of the signed-in user, in any state.
export type MyVideo = Video & {
    // STAGED / VALIDATING for a few seconds after the upload finishes, while
    // the server checks the file; VALIDATION_FAILED if it was rejected.
    state: "STAGED" | "VALIDATING" | "COMPLETED" | "VALIDATION_FAILED";
    processingState: ProcessingState;
    processingProgress: number | null; // 0–100 while TRANSCODING
};

export interface MyVideoPage {
    items: MyVideo[];
    nextCursor: string | null;
}

// The signed-in user's own videos, any visibility or processing state (sign-in required).
export async function listMyVideos(cursor?: string | null, signal?: AbortSignal) {
    const qs = new URLSearchParams({ limit: String(VIDEO_PAGE_SIZE) });
    if (cursor) qs.set("cursor", cursor);
    return (await (await ownerFetch(`/me/videos?${qs}`, { signal })).json()) as MyVideoPage;
}

// For the owner the response says canEdit, and a private video opens too.
export async function getVideo(videoId: string, token?: string, signal?: AbortSignal) {
    return (await (await ownerFetch(`/videos/${videoId}`, { token, signal })).json()) as Video;
}

const VIEWER_ID_KEY = "viewerId.v1";

// A random id for this browser, so the server can count one view per viewer
// when nobody is signed in. Not personal data; clearing site data resets it.
function viewerId(): string | undefined {
    try {
        let id = localStorage.getItem(VIEWER_ID_KEY);
        if (!id) {
            id = crypto.randomUUID();
            localStorage.setItem(VIEWER_ID_KEY, id);
        }
        return id;
    } catch {
        return undefined; // storage blocked: the server falls back to the IP
    }
}

// Reports one play. The server counts it as a view at most once per viewer per
// few hours (counted says whether this one did) and returns the total. Owner
// headers let a private video's owner count too.
export async function recordView(videoId: string, token?: string): Promise<{ viewCount: number; counted: boolean }> {
    const id = viewerId();
    const res = await ownerFetch(`/videos/${videoId}/view`, {
        method: "POST",
        token,
        keepalive: true,
        headers: id ? { "X-Viewer-Id": id } : {},
    });
    return (await res.json()) as { viewCount: number; counted: boolean };
}

// Owner only: with the upload token, or signed in as the uploader.
export async function updateVideoDetails(uploadId: string, token: string | undefined, patch: VideoDetailsPatch): Promise<Video> {
    const res = await ownerFetch(`/uploads/${uploadId}/details`, {
        method: "PATCH",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
    });
    return (await res.json()) as Video;
}

export const videoHlsUrl = (videoId: string) => `${API_BASE}/videos/${videoId}/hls/master.m3u8`;
