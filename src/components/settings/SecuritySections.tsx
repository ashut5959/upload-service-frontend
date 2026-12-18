import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Laptop, Loader2, LogOut, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { logout, logoutEverywhere } from "@/auth/session";
import { getActivity, listSessions, revokeOtherSessions, revokeSession, type SecurityEvent } from "@/services/auth.api";
import { formatTimeAgo } from "@/lib/format";
import { Notice, Section } from "./fields";
import { settingsKeys } from "./queryKeys";

// Where this account is signed in, and what has happened to it. Both live in
// auth-service; ending a session there also stops its access tokens in the
// other services within a second (auth.v1 → their denylists).

export function SessionsSection() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const sessions = useQuery({ queryKey: settingsKeys.sessions, queryFn: listSessions, refetchInterval: 60_000 });

    const refreshLists = () => {
        void queryClient.invalidateQueries({ queryKey: settingsKeys.sessions });
        void queryClient.invalidateQueries({ queryKey: settingsKeys.activity });
    };

    const revokeOne = useMutation({
        mutationFn: revokeSession,
        onSuccess: () => {
            toast.success("Signed out that device");
            refreshLists();
        },
        onError: (err) => toast.error(`Could not sign out that device: ${(err as Error).message}`),
    });

    const revokeOthers = useMutation({
        mutationFn: revokeOtherSessions,
        onSuccess: ({ revoked }) => {
            toast.success(revoked ? `Signed out ${revoked} other session${revoked === 1 ? "" : "s"}` : "No other sessions");
            refreshLists();
        },
        onError: (err) => toast.error(`Could not sign out other sessions: ${(err as Error).message}`),
    });

    const everywhere = useMutation({
        mutationFn: logoutEverywhere,
        onSettled: () => void navigate({ to: "/login" }),
    });

    const others = sessions.data?.filter((s) => !s.current).length ?? 0;

    return (
        <Section
            id="sessions"
            title="Where you're signed in"
            description="Each browser or device you signed in on. Signing one out takes effect everywhere within a second."
            owner="auth-service"
            icon={MonitorSmartphone}
            footer={
                <>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={others === 0 || revokeOthers.isPending}
                        onClick={() => revokeOthers.mutate()}
                    >
                        {revokeOthers.isPending && <Loader2 className="size-4 animate-spin" />}
                        Sign out other sessions
                    </Button>
                    <Button
                        variant="destructive"
                        size="sm"
                        disabled={everywhere.isPending}
                        onClick={() => {
                            if (window.confirm("Sign out on every device, including this one?")) everywhere.mutate();
                        }}
                    >
                        <LogOut className="size-4" />
                        Sign out everywhere
                    </Button>
                </>
            }
        >
            {sessions.isLoading && (
                <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Loading…
                </div>
            )}
            {sessions.isError && <Notice tone="warning">Could not load sessions: {(sessions.error as Error).message}</Notice>}
            {sessions.data?.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
                    <Laptop className="size-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                            {s.device}
                            {s.current && <Badge variant="success">This device</Badge>}
                            {!s.rememberMe && <Badge variant="outline">Until browser closes</Badge>}
                        </div>
                        <div className="text-sm text-muted-foreground" title={s.userAgent ?? undefined}>
                            {s.ip ?? "Unknown IP"} · signed in {formatTimeAgo(s.createdAt)} · active{" "}
                            {s.current ? "now" : formatTimeAgo(s.lastSeenAt)}
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={revokeOne.isPending && revokeOne.variables === s.id}
                        onClick={() => {
                            if (s.current) void logout().then(() => navigate({ to: "/login" }));
                            else revokeOne.mutate(s.id);
                        }}
                    >
                        Sign out
                    </Button>
                </div>
            ))}
        </Section>
    );
}

const EVENT_LABELS: Record<SecurityEvent["type"], string> = {
    register: "Account created",
    login_success: "Signed in",
    login_failed: "Failed sign-in",
    account_locked: "Locked after too many failed sign-ins",
    logout: "Signed out",
    session_revoked: "Session ended",
    refresh_reuse_detected: "Session ended: its sign-in was used from two places",
    password_changed: "Password changed",
    account_disabled: "Account disabled",
    account_enabled: "Account enabled",
};

const REASONS: Record<string, string> = {
    user_revoked: "by you",
    logout_all: "signed out everywhere",
    password_changed: "password changed",
    admin: "by an admin",
    account_disabled: "account disabled",
    idle_timeout: "inactive too long",
    expired: "reached its time limit",
    refresh_reuse: "possible stolen session",
};

const WARN: SecurityEvent["type"][] = ["login_failed", "account_locked", "refresh_reuse_detected", "account_disabled"];

function describe(e: SecurityEvent) {
    const reason = typeof e.metadata.reason === "string" ? REASONS[e.metadata.reason] : undefined;
    const count = Array.isArray(e.metadata.sessionIds) ? e.metadata.sessionIds.length : 0;
    let text = EVENT_LABELS[e.type] ?? e.type;
    if (e.type === "session_revoked" && count > 1) text = `${count} sessions ended`;
    if (reason) text += ` (${reason})`;
    if (e.type === "login_success" && e.metadata.rememberMe === false) text += " (until browser closes)";
    return text;
}

export function ActivitySection() {
    const activity = useQuery({ queryKey: settingsKeys.activity, queryFn: () => getActivity(20) });

    return (
        <Section
            id="activity"
            title="Security log"
            description="Recent sign-ins and session changes on your account. Something you don't recognise? Sign out everywhere and change your password."
            owner="auth-service"
            icon={ShieldCheck}
        >
            {activity.isLoading && (
                <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Loading…
                </div>
            )}
            {activity.isError && <Notice tone="warning">Could not load the security log: {(activity.error as Error).message}</Notice>}
            {activity.data?.length === 0 && <Notice>Nothing yet.</Notice>}
            {activity.data?.map((e, i) => (
                <div key={`${e.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 p-4 text-sm sm:px-5">
                    <span className={WARN.includes(e.type) ? "font-medium text-destructive" : "font-medium"}>{describe(e)}</span>
                    <span className="text-muted-foreground">
                        {e.ip ?? "unknown IP"} · {formatTimeAgo(e.at)}
                    </span>
                </div>
            ))}
        </Section>
    );
}
