import { useQuery } from "@tanstack/react-query";
import { Activity, CheckCircle2, History, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { API_BASE } from "@/services/upload.api";
import {
    getServiceStatus,
    getTranscodeSettingsHistory,
    getUploadSettingsHistory,
    TRANSCODE_API_BASE,
    type HistoryEntry,
} from "@/services/settings.api";
import { formatTimeAgo } from "@/lib/format";
import { AUTH_API_BASE } from "@/auth/session";
import { Notice, Section } from "./fields";
import { settingsKeys } from "./queryKeys";

const SERVICES = [
    { name: "upload-service", base: API_BASE },
    { name: "transcode-service", base: TRANSCODE_API_BASE },
    { name: "auth-service", base: AUTH_API_BASE },
];

// Short, readable list of a /status body: "database ok · kafka configured · queued 2".
function describeDetails(details: Record<string, unknown> | null) {
    if (!details) return null;
    const parts: string[] = [];
    for (const [key, value] of Object.entries(details)) {
        if (key === "service") continue;
        if (value && typeof value === "object") {
            for (const [k, v] of Object.entries(value as Record<string, unknown>)) parts.push(`${k.toLowerCase()} ${String(v)}`);
        } else {
            parts.push(`${key} ${String(value)}`);
        }
    }
    return parts.join(" · ");
}

export function StatusSection() {
    const query = useQuery({
        queryKey: ["settings", "status"],
        queryFn: () => Promise.all(SERVICES.map((s) => getServiceStatus(s.name, s.base))),
        refetchInterval: 30_000,
    });

    return (
        <Section
            id="status"
            title="Status"
            description="Whether the services behind these settings are reachable. Checks again every 30 seconds."
            owner="All services"
            icon={Activity}
            footer={
                <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
                    <RefreshCw className={`size-4 ${query.isFetching ? "animate-spin" : ""}`} />
                    Check now
                </Button>
            }
        >
            {query.isLoading && (
                <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Checking…
                </div>
            )}
            {query.data?.map((s) => (
                <div key={s.name} className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
                    {s.ok ? <CheckCircle2 className="size-5 text-emerald-600" /> : <XCircle className="size-5 text-destructive" />}
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{s.name}</div>
                        <div className="text-sm text-muted-foreground">{s.ok ? describeDetails(s.details) : s.error}</div>
                    </div>
                    <Badge variant={s.ok ? "success" : "destructive"}>{s.ok ? `Up · ${s.latencyMs} ms` : "Down"}</Badge>
                </div>
            ))}
        </Section>
    );
}

type Change = { service: string; entry: HistoryEntry };

const LABELS: Record<string, string> = {
    maxFileSizeBytes: "Largest file",
    allowedContentTypes: "Allowed types",
    minChunkSize: "Min chunk",
    maxChunkSize: "Max chunk",
    dedupEnabled: "Skip duplicates",
    incompleteExpiryHours: "Expiry hours",
    profileId: "Profile",
    autoTranscode: "Process automatically",
    customRenditions: "Qualities",
};

const show = (v: unknown) => (v === null || v === undefined ? "default" : Array.isArray(v) ? v.join(", ") || "none" : String(v));

// Field-by-field differences between two saved versions.
function diff(entry: HistoryEntry) {
    const keys = Object.keys(entry.newValue);
    return keys
        .filter((k) => JSON.stringify(entry.oldValue?.[k] ?? null) !== JSON.stringify(entry.newValue[k] ?? null))
        .map((k) => ({ key: LABELS[k] ?? k, from: entry.oldValue ? show(entry.oldValue[k]) : null, to: show(entry.newValue[k]) }));
}

export function HistorySection() {
    const query = useQuery({
        queryKey: settingsKeys.history,
        queryFn: async () => {
            // One service being down must not hide the other's history.
            const [uploads, transcode] = await Promise.allSettled([getUploadSettingsHistory(), getTranscodeSettingsHistory()]);
            const changes: Change[] = [
                ...(uploads.status === "fulfilled" ? uploads.value.map((entry) => ({ service: "Upload limits", entry })) : []),
                ...(transcode.status === "fulfilled" ? transcode.value.map((entry) => ({ service: "Video quality", entry })) : []),
            ].sort((a, b) => b.entry.changedAt.localeCompare(a.entry.changedAt));
            const failed = [uploads.status === "rejected" && "upload-service", transcode.status === "rejected" && "transcode-service"].filter(Boolean);
            return { changes, failed };
        },
    });

    return (
        <Section id="history" title="Change history" description="Every saved change to your server settings, newest first." owner="upload + transcode" icon={History}>
            {query.isLoading && (
                <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Loading…
                </div>
            )}
            {query.data?.failed.length ? <Notice tone="warning">Could not load history from {query.data.failed.join(" and ")}.</Notice> : null}
            {query.data && query.data.changes.length === 0 && <Notice>No changes yet. Server settings are on their defaults.</Notice>}
            {query.data?.changes.slice(0, 20).map(({ service, entry }) => (
                <div key={`${service}-${entry.version}`} className="p-4 text-sm sm:px-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium">
                            {service} · version {entry.version}
                        </span>
                        <span className="text-muted-foreground">
                            {formatTimeAgo(entry.changedAt)}
                            {entry.changedBy ? ` by ${entry.changedBy}` : ""}
                        </span>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                        {diff(entry).map((d) => (
                            <li key={d.key}>
                                {d.key}: {d.from === null ? d.to : `${d.from} → ${d.to}`}
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </Section>
    );
}
