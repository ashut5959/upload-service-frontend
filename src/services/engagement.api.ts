import { authFetch } from "@/auth/session";
import { HttpError } from "@/services/upload.api";

// ===========================================================================
// engagement-service: likes (views move here later). Called directly, like
// the other services; who is liking comes from the access token.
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

export const engagementApi = {
  stats: (videoId: string) =>
    request<VideoStats>(`/videos/${encodeURIComponent(videoId)}/stats`),
  // Idempotent: liking twice (or unliking twice) changes nothing.
  setLike: (videoId: string, like: boolean) =>
    request<VideoStats>(`/videos/${encodeURIComponent(videoId)}/like`, {
      method: like ? "PUT" : "DELETE",
    }),
};
