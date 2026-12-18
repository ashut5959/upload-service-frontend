import { AUTH_API_BASE, authFetch } from "@/auth/session";
import { HttpError } from "@/services/upload.api";

// ===========================================================================
// auth-service: the signed-in user's sessions and security log.
// Sign-in itself lives in src/auth/session.ts.
// ===========================================================================

export type UserSession = {
    id: string;
    current: boolean;
    device: string; // "Chrome on Linux"
    userAgent: string | null;
    ip: string | null;
    createdAt: string;
    lastSeenAt: string; // last token refresh, so accurate to ~15 minutes
    expiresAt: string;
    rememberMe: boolean;
};

export type SecurityEvent = {
    type:
        | "register"
        | "login_success"
        | "login_failed"
        | "account_locked"
        | "logout"
        | "session_revoked"
        | "refresh_reuse_detected"
        | "password_changed"
        | "account_disabled"
        | "account_enabled"
        | "password_reset_requested"
        | "password_reset"
        | "email_verified"
        | "email_verify_failed";
    at: string;
    ip: string | null;
    userAgent: string | null;
    sessionId: string | null;
    metadata: Record<string, unknown>;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await authFetch(`${AUTH_API_BASE}${path}`, {
        ...init,
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(init.headers as Record<string, string>) },
    });
    if (!res.ok) {
        let message = `HTTP ${res.status}`;
        try {
            message = (await res.json())?.message ?? message;
        } catch {
            // not JSON
        }
        throw new HttpError(res.status, message);
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
}

export const listSessions = () => request<{ sessions: UserSession[] }>("/auth/sessions").then((r) => r.sessions);

export const revokeSession = (id: string) => request<void>(`/auth/sessions/${id}`, { method: "DELETE" });

export const revokeOtherSessions = () =>
    request<{ revoked: number }>("/auth/sessions/revoke-others", { method: "POST" });

export const getActivity = (limit = 20) =>
    request<{ events: SecurityEvent[] }>(`/auth/activity?limit=${limit}`).then((r) => r.events);
