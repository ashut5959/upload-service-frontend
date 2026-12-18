import { useSyncExternalStore } from "react";

// ===========================================================================
// Signed-in session (auth-service).
//
// The access token (short-lived JWT) lives only in memory. The refresh token
// is an httpOnly cookie that page scripts never see; on load and before the
// access token runs out we trade it at /auth/refresh for a new pair.
//
// Tabs share the cookie, and every refresh replaces it, so refreshes are
// serialized across tabs (Web Locks) and each tab tells the others about
// sign-in, sign-out and new tokens (BroadcastChannel).
// ===========================================================================

export const AUTH_API_BASE = (import.meta.env.VITE_AUTH_API_URL || "http://localhost:3010").replace(/\/$/, "");

export type AuthUser = {
    id: string;
    tenantId: string;
    email: string;
    displayName: string;
    userType: string;
    role: "user" | "admin";
    emailVerified: boolean;
};

export type AuthState =
    | { status: "loading"; user: null; error: null }
    | { status: "signedIn"; user: AuthUser; error: null }
    | { status: "signedOut"; user: null; error: string | null };

type SessionBody = { accessToken: string; expiresIn: number; user: AuthUser };

export class AuthError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

// Refresh this long before the access token expires.
const EARLY_REFRESH_MS = 60_000;

let state: AuthState = { status: "loading", user: null, error: null };
let accessToken: string | null = null;
let expiresAt = 0;
const listeners = new Set<() => void>();
const userChangeListeners = new Set<() => void>();

const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("uploads-auth") : null;
type TabMessage =
    | { type: "session"; accessToken: string; expiresAt: number; user: AuthUser }
    | { type: "signedOut" };

function setState(next: AuthState) {
    const userChanged = state.user?.id !== next.user?.id;
    state = next;
    listeners.forEach((l) => l());
    if (userChanged) userChangeListeners.forEach((l) => l());
}

// Not a secret: remembers whether this browser was last signed in or out, so
// a signed-out visitor's load skips /auth/refresh (which would 401 and show
// up as a console error). The httpOnly cookie still decides: with no hint
// yet (first visit, or a session from before this existed) we ask once.
const HINT_KEY = "uploads.auth.signedIn";
const setHint = (on: boolean) => {
    try {
        localStorage.setItem(HINT_KEY, on ? "1" : "0");
    } catch {
        // storage blocked: we just always try the refresh
    }
};
const knownSignedOut = () => {
    try {
        return localStorage.getItem(HINT_KEY) === "0";
    } catch {
        return false;
    }
};

function adopt(token: string, until: number, user: AuthUser) {
    setHint(true);
    accessToken = token;
    expiresAt = until;
    setState({ status: "signedIn", user, error: null });
}

function clear(error: string | null = null) {
    setHint(false);
    accessToken = null;
    expiresAt = 0;
    setState({ status: "signedOut", user: null, error });
}

function applySession(body: SessionBody) {
    const until = Date.now() + body.expiresIn * 1000;
    adopt(body.accessToken, until, body.user);
    channel?.postMessage({ type: "session", accessToken: body.accessToken, expiresAt: until, user: body.user } satisfies TabMessage);
}

channel?.addEventListener("message", (e: MessageEvent<TabMessage>) => {
    if (e.data.type === "session") adopt(e.data.accessToken, e.data.expiresAt, e.data.user);
    else clear();
});

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${AUTH_API_BASE}${path}`, {
        ...init,
        credentials: "include",
        headers: { "Content-Type": "application/json", ...init.headers },
    });
    if (res.status === 204) return undefined as T;
    let body: { message?: string } | null = null;
    try {
        body = await res.json();
    } catch {
        // empty or not JSON
    }
    if (!res.ok) throw new AuthError(res.status, body?.message ?? `HTTP ${res.status}`);
    return body as T;
}

const freshEnough = () => !!accessToken && expiresAt - EARLY_REFRESH_MS > Date.now();

async function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
    if (typeof navigator !== "undefined" && navigator.locks) {
        return navigator.locks.request("uploads-auth-refresh", fn);
    }
    return fn();
}

let refreshing: Promise<string | null> | null = null;

// A new access token from the refresh cookie; null when not signed in.
export function refreshSession(): Promise<string | null> {
    refreshing ??= withRefreshLock(async () => {
        // Another tab may have refreshed while we waited for the lock.
        if (freshEnough()) return accessToken;
        try {
            const body = await call<SessionBody>("/auth/refresh", { method: "POST" });
            applySession(body);
            return body.accessToken;
        } catch (err) {
            if (err instanceof AuthError && err.status === 401) {
                clear();
                return null;
            }
            // auth-service unreachable: keep what we have, report if nothing.
            if (state.status === "loading") clear("Can't reach the sign-in service. Is auth-service running?");
            return accessToken;
        }
    }).finally(() => {
        refreshing = null;
    });
    return refreshing;
}

export async function getAccessToken(): Promise<string | null> {
    if (freshEnough()) return accessToken;
    if (state.status === "signedOut") return null;
    return refreshSession();
}

export async function authHeaders(): Promise<Record<string, string>> {
    const token = await getAccessToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

// fetch with the access token; on a 401 refreshes once and retries.
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const send = async () =>
        fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...(await authHeaders()) } });
    const res = await send();
    if (res.status !== 401 || state.status !== "signedIn") return res;
    expiresAt = 0;
    if (!(await refreshSession())) return res;
    return send();
}

let bootstrapped = false;
// Restore the session from the refresh cookie once, at startup.
export function bootstrapAuth() {
    if (bootstrapped) return;
    bootstrapped = true;
    if (knownSignedOut()) clear();
    else void refreshSession();
}

// rememberMe off: the session ends when the browser closes (and after 12 h).
export async function login(email: string, password: string, rememberMe = true) {
    applySession(
        await call<SessionBody>("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password, rememberMe }),
        })
    );
}

export async function register(email: string, password: string, displayName: string) {
    applySession(
        await call<SessionBody>("/auth/register", {
            method: "POST",
            body: JSON.stringify({ email, password, displayName }),
        })
    );
}

export async function logout() {
    try {
        await call("/auth/logout", { method: "POST" });
    } finally {
        clear();
        channel?.postMessage({ type: "signedOut" } satisfies TabMessage);
    }
}

// Ends every session of this account, on every device, this one included.
export async function logoutEverywhere() {
    try {
        const res = await authFetch(`${AUTH_API_BASE}/auth/logout-all`, { method: "POST", credentials: "include" });
        if (!res.ok && res.status !== 401) throw new AuthError(res.status, `HTTP ${res.status}`);
    } finally {
        clear();
        channel?.postMessage({ type: "signedOut" } satisfies TabMessage);
    }
}

// ----------------------------------------------- password and email links

// Same answer whether or not the email has an account.
export async function requestPasswordReset(email: string) {
    await call("/auth/password/forgot", { method: "POST", body: JSON.stringify({ email }) });
}

// Ends every session; the user signs in again with the new password.
export async function resetPassword(token: string, newPassword: string) {
    await call("/auth/password/reset", { method: "POST", body: JSON.stringify({ token, newPassword }) });
    clear();
    channel?.postMessage({ type: "signedOut" } satisfies TabMessage);
}

// Works signed in or not (the link may be opened in another browser).
export async function verifyEmail(token: string) {
    const { user } = await call<{ user: AuthUser }>("/auth/email/verify", {
        method: "POST",
        body: JSON.stringify({ token }),
    });
    if (state.status === "signedIn" && state.user.id === user.id) updateUser(user);
}

export async function resendVerification(): Promise<{ sent: boolean }> {
    const res = await authFetch(`${AUTH_API_BASE}/auth/email/resend`, { method: "POST", credentials: "include" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new AuthError(res.status, body?.message ?? `HTTP ${res.status}`);
    return body as { sent: boolean };
}

// Other devices are signed out; this one stays.
export async function changePassword(currentPassword: string, newPassword: string) {
    const res = await authFetch(`${AUTH_API_BASE}/auth/password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new AuthError(res.status, body?.message ?? `HTTP ${res.status}`);
    }
}

function updateUser(user: AuthUser) {
    if (!accessToken) return;
    adopt(accessToken, expiresAt, user);
    channel?.postMessage({ type: "session", accessToken, expiresAt, user } satisfies TabMessage);
}

// Runs when the signed-in user changes (sign-in, sign-out, switch), so
// per-user caches can be dropped.
export function onUserChange(cb: () => void): () => void {
    userChangeListeners.add(cb);
    return () => userChangeListeners.delete(cb);
}

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
};

export function useAuth(): AuthState {
    return useSyncExternalStore(subscribe, () => state);
}
