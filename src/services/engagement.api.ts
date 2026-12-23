import { authFetch } from "@/auth/session";
import { HttpError } from "@/services/upload.api";

// ===========================================================================
// engagement-service: likes and views. Called directly, like the other
// services; who is liking or watching comes from the access token.
// ===========================================================================

export const ENGAGEMENT_API_BASE = (
  import.meta.env.VITE_ENGAGEMENT_API_URL || "http://localhost:3020"
).replace(/\/$/, "");

export type VideoStats = {
  videoId: string;
  likes: number;
  // null when signed out
  liked: boolean | null;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(`${ENGAGEMENT_API_BASE}${path}`, init);
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      message = (await res.json())?.message ?? message;
    } catch {
      // not JSON
    }
    throw new HttpError(res.status, message);
  }
  return (await res.json()) as T;
}

export type ViewResult = {
  videoId: string;
  viewCount: number;
  counted: boolean;
};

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

export const engagementApi = {
  stats: (videoId: string) =>
    request<VideoStats>(`/videos/${encodeURIComponent(videoId)}/stats`),
  // Idempotent: liking twice (or unliking twice) changes nothing.
  setLike: (videoId: string, like: boolean) =>
    request<VideoStats>(`/videos/${encodeURIComponent(videoId)}/like`, {
      method: like ? "PUT" : "DELETE",
    }),
  // One play. The server counts it as a view at most once per viewer per few
  // hours (counted says whether this one did) and returns the total. Signed
  // in, the owner's plays of a private video count too.
  recordView: (videoId: string) => {
    const id = viewerId();
    return request<ViewResult>(`/videos/${encodeURIComponent(videoId)}/view`, {
      method: "POST",
      keepalive: true,
      headers: id ? { "X-Viewer-Id": id } : {},
    });
  },
};
