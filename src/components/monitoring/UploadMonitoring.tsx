import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Ban, CheckCircle2, Clapperboard, Clock, Files, Loader, Loader2, RefreshCw, XCircle, type LucideIcon } from "lucide-react";
import {
    adminApi,
    BUCKETS,
    PROCESSING_BUCKETS,
    reportApi,
    type Bucket,
    type ProcessingBucket,
    type TranscodingReport,
    type UploadTimeseries,
} from "@/services/report.api";
import { formatBytes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";

const REFRESH_MS = 10_000;

// Colors validated (light + dark, adjacent CVD separation) in this stack order.
const BUCKET_META: Record<Bucket, { label: string; icon: LucideIcon; swatch: string; badge: "success" | "info" | "secondary" | "warning" | "destructive"; hint: string }> = {
    completed: { label: "Completed", icon: CheckCircle2, swatch: "bg-[#0aac23]", badge: "success", hint: "Stored and verified" },
    processing: { label: "Processing", icon: Loader, swatch: "bg-[#ee7fac] dark:bg-[#e24d8b]", badge: "secondary", hint: "All parts in, finalizing" },
    pending: { label: "Pending", icon: Clock, swatch: "bg-[#257de0] dark:bg-[#338ced]", badge: "info", hint: "Started, parts still uploading" },
    canceled: { label: "Canceled", icon: Ban, swatch: "bg-[#f2a600] dark:bg-[#d28e05]", badge: "warning", hint: "Canceled by user or expired" },
    failed: { label: "Failed", icon: XCircle, swatch: "bg-[#dc3c3d]", badge: "destructive", hint: "Validation or processing failed" },
};

// Same hues as the upload buckets: in progress = pink, waiting = blue, done = green, failed = red.
const PROCESSING_META: Record<ProcessingBucket, { label: string; icon: LucideIcon; swatch: string; badge: "success" | "info" | "secondary" | "destructive"; hint: string }> = {
    transcoding: { label: "Transcoding", icon: Loader, swatch: "bg-[#ee7fac] dark:bg-[#e24d8b]", badge: "secondary", hint: "ffmpeg is converting these to HLS right now" },
    queued: { label: "Queued", icon: Clock, swatch: "bg-[#257de0] dark:bg-[#338ced]", badge: "info", hint: "Uploaded, waiting for a free transcoder" },
    ready: { label: "Ready", icon: Clapperboard, swatch: "bg-[#0aac23]", badge: "success", hint: "HLS stream available" },
    failed: { label: "Failed", icon: XCircle, swatch: "bg-[#dc3c3d]", badge: "destructive", hint: "Transcoding gave up (bad file or out of retries)" },
};

const PROCESSING_STATE_TO_BUCKET: Record<TranscodingReport["active"][number]["processingState"], ProcessingBucket> = {
    PENDING: "queued",
    TRANSCODING: "transcoding",
    READY: "ready",
    FAILED: "failed",
};

const elapsed = (since: string) => formatDuration((Date.now() - new Date(since).getTime()) / 1000);

const STATE_TO_BUCKET: Record<string, Bucket> = {
    INIT: "pending",
    UPLOADING: "pending",
    STAGED: "processing",
    VALIDATING: "processing",
    COMPLETED: "completed",
    CANCELED: "canceled",
    VALIDATION_FAILED: "failed",
    FAILED: "failed",
};

const nf = new Intl.NumberFormat();

export default function UploadMonitoring() {
    const [days, setDays] = useState(14);
    const [tenantId, setTenantId] = useState("");
    const [bucket, setBucket] = useState<Bucket | undefined>();
    const filter = { tenantId: tenantId.trim() || undefined };

    const summary = useQuery({
        queryKey: ["report", "summary", filter],
        queryFn: () => reportApi.summary(filter),
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData,
    });
    const series = useQuery({
        queryKey: ["report", "timeseries", filter, days],
        queryFn: () => reportApi.timeseries(filter, days),
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData,
    });
    const recent = useQuery({
        queryKey: ["report", "recent", filter, bucket],
        queryFn: () => reportApi.recent(filter, 25, bucket),
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData,
    });

    const transcoding = useQuery({
        queryKey: ["report", "transcoding", filter],
        queryFn: () => reportApi.transcoding(filter),
        refetchInterval: REFRESH_MS,
        placeholderData: keepPreviousData,
    });

    const refreshAll = () => {
        summary.refetch();
        transcoding.refetch();
        series.refetch();
        recent.refetch();
    };

    const s = summary.data;

    return (
        <div className="flex flex-col gap-6">
            {/* Header + filters, one row */}
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Upload monitoring</h1>
                    <p className="text-sm text-muted-foreground">
                        {s ? `Updated ${new Date(s.generatedAt).toLocaleTimeString()} · refreshes every ${REFRESH_MS / 1000}s` : "Loading…"}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Input
                        className="h-9 w-44"
                        placeholder="Filter by tenant ID"
                        value={tenantId}
                        onChange={(e) => setTenantId(e.target.value)}
                    />
                    <Button variant="outline" size="sm" onClick={refreshAll} aria-label="Refresh">
                        <RefreshCw className={cn("h-4 w-4", summary.isFetching && "animate-spin")} />
                    </Button>
                </div>
            </div>

            {summary.isError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                    Couldn't load stats: {String(summary.error)}
                </div>
            )}

            {/* KPI tiles */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <StatTile
                    icon={Files}
                    label="Total uploads"
                    value={s?.total}
                    sub={s ? `${formatBytes(s.totalBytes)}${s.successRate === null ? "" : ` · ${(s.successRate * 100).toFixed(1)}% success`}` : undefined}
                    hint="Success = completed ÷ (completed + canceled + failed)"
                />
                {BUCKETS.map((b) => (
                    <StatTile
                        key={b}
                        icon={BUCKET_META[b].icon}
                        swatch={BUCKET_META[b].swatch}
                        label={BUCKET_META[b].label}
                        value={s?.counts[b]}
                        sub={s ? formatBytes(s.bytes[b]) : undefined}
                        hint={BUCKET_META[b].hint}
                        active={bucket === b}
                        onClick={() => setBucket(bucket === b ? undefined : b)}
                    />
                ))}
            </div>

            <TranscodingSection report={transcoding.data} error={transcoding.isError ? String(transcoding.error) : null} />

            {/* Daily chart */}
            <section className="rounded-xl border bg-card p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="font-medium">Uploads started per day</h2>
                        <p className="text-xs text-muted-foreground">Split by current state · days in UTC</p>
                    </div>
                    <div className="flex gap-1">
                        {[7, 14, 30, 90].map((d) => (
                            <Button key={d} size="sm" variant={d === days ? "default" : "ghost"} onClick={() => setDays(d)}>
                                {d}d
                            </Button>
                        ))}
                    </div>
                </div>
                <Legend />
                {series.data ? <DailyChart data={series.data} /> : <Skeleton className="h-56 w-full" />}
            </section>

            {/* Recent uploads */}
            <section className="rounded-xl border bg-card">
                <div className="flex items-center justify-between border-b p-4">
                    <h2 className="font-medium">
                        Recent uploads{bucket && <span className="text-muted-foreground"> · {BUCKET_META[bucket].label}</span>}
                    </h2>
                    {bucket && (
                        <Button size="sm" variant="ghost" onClick={() => setBucket(undefined)}>
                            Show all
                        </Button>
                    )}
                </div>
                <RecentTable rows={recent.data} loading={recent.isLoading} />
            </section>
        </div>
    );
}

function StatTile(props: {
    icon: LucideIcon;
    label: string;
    value?: number;
    sub?: string;
    hint?: string;
    swatch?: string;
    active?: boolean;
    onClick?: () => void;
}) {
    const Icon = props.icon;
    const Comp = props.onClick ? "button" : "div";
    return (
        <Comp
            onClick={props.onClick}
            title={props.hint}
            className={cn(
                "flex flex-col gap-1 rounded-xl border bg-card p-4 text-left transition-colors",
                props.onClick && "hover:bg-accent/50",
                props.active && "ring-2 ring-primary"
            )}
        >
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {props.swatch && <span className={cn("h-2.5 w-2.5 rounded-sm", props.swatch)} />}
                <Icon className="h-4 w-4" />
                {props.label}
            </div>
            {props.value === undefined ? (
                <Skeleton className="h-8 w-16" />
            ) : (
                <div className="text-3xl font-semibold tabular-nums">{nf.format(props.value)}</div>
            )}
            <div className="min-h-4 truncate text-xs text-muted-foreground" title={props.sub}>
                {props.sub}
            </div>
        </Comp>
    );
}

function Legend() {
    return (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {BUCKETS.map((b) => (
                <span key={b} className="flex items-center gap-1.5">
                    <span className={cn("h-2.5 w-2.5 rounded-sm", BUCKET_META[b].swatch)} />
                    {BUCKET_META[b].label}
                </span>
            ))}
        </div>
    );
}

function DailyChart({ data }: { data: UploadTimeseries }) {
    const [hover, setHover] = useState<number | null>(null);
    const [asTable, setAsTable] = useState(false);
    const totals = data.points.map((p) => BUCKETS.reduce((n, b) => n + p[b], 0));
    const max = Math.max(1, ...totals);
    const labelEvery = Math.ceil(data.points.length / 8);
    const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

    if (asTable) {
        return (
            <>
                <div className="max-h-72 overflow-auto">
                    <table className="w-full text-sm tabular-nums">
                        <thead className="text-left text-xs text-muted-foreground">
                            <tr>
                                <th className="py-1">Day</th>
                                {BUCKETS.map((b) => <th key={b} className="py-1 text-right">{BUCKET_META[b].label}</th>)}
                                <th className="py-1 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.points.map((p, i) => (
                                <tr key={p.day} className="border-t">
                                    <td className="py-1">{shortDay(p.day)}</td>
                                    {BUCKETS.map((b) => <td key={b} className="py-1 text-right">{p[b]}</td>)}
                                    <td className="py-1 text-right font-medium">{totals[i]}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <button className="mt-2 text-xs text-muted-foreground underline" onClick={() => setAsTable(false)}>Show chart</button>
            </>
        );
    }

    return (
        <>
            <div className="flex gap-2">
                {/* Y axis: just the max and zero */}
                <div className="flex h-56 flex-col justify-between text-right text-[11px] tabular-nums text-muted-foreground">
                    <span>{nf.format(max)}</span>
                    <span>0</span>
                </div>
                <div className="relative flex-1">
                    <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" />
                    <div className="flex h-56 items-end gap-[2px] border-b border-border" onMouseLeave={() => setHover(null)}>
                        {data.points.map((p, i) => {
                            const present = BUCKETS.filter((b) => p[b] > 0);
                            return (
                                <div
                                    key={p.day}
                                    className={cn("relative flex h-full flex-1 flex-col justify-end", hover === i && "bg-accent/60")}
                                    onMouseEnter={() => setHover(i)}
                                >
                                    {/* Stack: first bucket at the bottom; 2px surface gap between segments */}
                                    <div
                                        className="mx-auto flex w-full max-w-10 flex-col-reverse gap-[2px]"
                                        style={{ height: `${(totals[i] / max) * 100}%` }}
                                    >
                                        {present.map((b, j) => (
                                            <div
                                                key={b}
                                                className={cn(BUCKET_META[b].swatch, j === present.length - 1 && "rounded-t-[4px]")}
                                                style={{ flexGrow: p[b], flexBasis: 0, minHeight: 2 }}
                                            />
                                        ))}
                                    </div>
                                    {hover === i && (
                                        <div
                                            className={cn(
                                                "absolute bottom-full z-10 mb-2 w-40 rounded-md border bg-popover p-2 text-xs text-popover-foreground shadow-md",
                                                i > data.points.length / 2 ? "right-0" : "left-0"
                                            )}
                                        >
                                            <div className="mb-1 font-medium">{shortDay(p.day)} · {totals[i]} total</div>
                                            {BUCKETS.map((b) => (
                                                <div key={b} className="flex items-center justify-between gap-2">
                                                    <span className="flex items-center gap-1.5">
                                                        <span className={cn("h-2 w-2 rounded-sm", BUCKET_META[b].swatch)} />
                                                        {BUCKET_META[b].label}
                                                    </span>
                                                    <span className="tabular-nums">{p[b]}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    <div className="mt-1 flex gap-[2px] text-[11px] text-muted-foreground">
                        {data.points.map((p, i) => (
                            <span key={p.day} className="flex-1 truncate text-center">
                                {i % labelEvery === 0 ? shortDay(p.day) : ""}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
            <button className="mt-2 text-xs text-muted-foreground underline" onClick={() => setAsTable(true)}>Show as table</button>
        </>
    );
}

function RecentTable({ rows, loading }: { rows?: Awaited<ReturnType<typeof reportApi.recent>>; loading: boolean }) {
    if (loading) return <div className="p-4"><Skeleton className="h-24 w-full" /></div>;
    if (!rows?.length) return <p className="p-4 text-sm text-muted-foreground">No uploads found.</p>;

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                        <th className="px-4 py-2 font-medium">File</th>
                        <th className="px-4 py-2 font-medium">State</th>
                        <th className="px-4 py-2 font-medium">Progress</th>
                        <th className="px-4 py-2 text-right font-medium">Size</th>
                        <th className="px-4 py-2 font-medium">User</th>
                        <th className="px-4 py-2 font-medium">Last update</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => {
                        const b = STATE_TO_BUCKET[r.state] ?? "pending";
                        const done = r.uploadedParts ?? 0;
                        const pct = r.totalParts ? Math.round((done / r.totalParts) * 100) : 0;
                        return (
                            <tr key={r.uploadId} className="border-t">
                                <td className="max-w-72 truncate px-4 py-2" title={r.filename}>{r.filename}</td>
                                <td className="px-4 py-2">
                                    <Badge variant={BUCKET_META[b].badge} title={r.lastError ?? undefined}>{r.state}</Badge>
                                </td>
                                <td className="px-4 py-2 tabular-nums text-muted-foreground">
                                    {done}/{r.totalParts} parts ({pct}%)
                                </td>
                                <td className="px-4 py-2 text-right tabular-nums">{formatBytes(r.size)}</td>
                                <td className="px-4 py-2 text-muted-foreground">{r.uploadedById}</td>
                                <td className="px-4 py-2 text-muted-foreground">{new Date(r.updatedAt).toLocaleString()}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function TranscodingSection({ report, error }: { report?: TranscodingReport; error: string | null }) {
    return (
        <section className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b p-4">
                <div>
                    <h2 className="font-medium">Video transcoding</h2>
                    <p className="text-xs text-muted-foreground">
                        Videos converted to adaptive HLS after upload
                        {report && ` · ${nf.format(report.totalVideos)} videos so far`}
                    </p>
                </div>
            </div>

            {error && <p className="p-4 text-sm text-destructive">Couldn't load transcoding stats: {error}</p>}

            <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-4">
                {PROCESSING_BUCKETS.map((b) => (
                    <StatTile
                        key={b}
                        icon={PROCESSING_META[b].icon}
                        swatch={PROCESSING_META[b].swatch}
                        label={PROCESSING_META[b].label}
                        value={report?.counts[b]}
                        sub={report ? formatBytes(report.bytes[b]) : undefined}
                        hint={PROCESSING_META[b].hint}
                    />
                ))}
            </div>

            <div className="grid gap-4 px-4 pb-4 lg:grid-cols-5">
                <div className="lg:col-span-3">
                    <h3 className="mb-2 text-sm font-medium">In progress &amp; queue</h3>
                    {!report ? (
                        <Skeleton className="h-24 w-full" />
                    ) : report.active.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                            Nothing is transcoding right now.
                        </p>
                    ) : (
                        <div className="overflow-x-auto rounded-lg border">
                            <table className="w-full text-sm">
                                <thead className="text-left text-xs text-muted-foreground">
                                    <tr>
                                        <th className="px-3 py-2 font-medium">#</th>
                                        <th className="px-3 py-2 font-medium">Video</th>
                                        <th className="px-3 py-2 font-medium">State</th>
                                        <th className="px-3 py-2 font-medium">Progress</th>
                                        <th className="px-3 py-2 font-medium">For</th>
                                        <th className="px-3 py-2 text-right font-medium">Size</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.active.map((v) => {
                                        const b = PROCESSING_STATE_TO_BUCKET[v.processingState];
                                        const running = v.processingState === "TRANSCODING";
                                        return (
                                            <tr key={v.uploadId} className="border-t">
                                                <td className="px-3 py-2 tabular-nums text-muted-foreground">
                                                    {running ? <Loader2 className="size-3.5 animate-spin" aria-label="running" /> : v.position}
                                                </td>
                                                <td className="max-w-64 px-3 py-2">
                                                    <div className="flex items-center gap-2">
                                                        <Thumb url={v.posterUrl} />
                                                        <span className="truncate" title={v.filename}>{v.filename}</span>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <Badge variant={PROCESSING_META[b].badge}>{PROCESSING_META[b].label}</Badge>
                                                </td>
                                                <td className="min-w-36 px-3 py-2">
                                                    {running ? (
                                                        <div className="flex flex-col gap-1">
                                                            <div className="flex items-center gap-2">
                                                                <Progress value={v.progress ?? 0} className="h-1.5" />
                                                                <span className="w-9 text-right text-xs font-medium tabular-nums">{v.progress ?? 0}%</span>
                                                            </div>
                                                            <span className="text-[11px] text-muted-foreground">
                                                                {v.stage === "downloading"
                                                                    ? "Preparing"
                                                                    : v.stage === "uploading"
                                                                      ? "Publishing"
                                                                      : v.etaSec != null
                                                                        ? `~${formatDuration(v.etaSec)} left`
                                                                        : "Estimating…"}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-muted-foreground">Waiting</span>
                                                    )}
                                                </td>
                                                <td
                                                    className="px-3 py-2 tabular-nums text-muted-foreground"
                                                    title={`${running ? "Started" : "Waiting since"} ${new Date(v.since).toLocaleString()}`}
                                                >
                                                    {elapsed(v.since)}
                                                </td>
                                                <td className="px-3 py-2 text-right tabular-nums">{formatBytes(v.size)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className="lg:col-span-2">
                    <h3 className="mb-2 text-sm font-medium">Recently finished</h3>
                    {!report ? (
                        <Skeleton className="h-24 w-full" />
                    ) : report.recentlyFinished.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No finished videos yet.</p>
                    ) : (
                        <ul className="divide-y rounded-lg border text-sm">
                            {report.recentlyFinished.map((v) => {
                                const ok = v.processingState === "READY";
                                const Icon = ok ? CheckCircle2 : AlertCircle;
                                return (
                                    <li key={v.uploadId} className="flex items-center gap-2 px-3 py-2" title={v.processingError ?? undefined}>
                                        <Icon className={cn("size-4 shrink-0", ok ? "text-[#0aac23]" : "text-[#dc3c3d]")} aria-label={ok ? "Ready" : "Failed"} />
                                        <Thumb url={v.posterUrl} />
                                        <span className="min-w-0 flex-1 truncate" title={v.filename}>{v.filename}</span>
                                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{elapsed(v.since)} ago</span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>

            {report && report.failed.length > 0 && (
                <div className="border-t p-4">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                        <XCircle className="size-4 text-[#dc3c3d]" />
                        Failed videos
                        <span className="font-normal text-muted-foreground">· {nf.format(report.counts.failed)}</span>
                    </h3>
                    <ul className="divide-y rounded-lg border text-sm">
                        {report.failed.map((v) => (
                            <li key={v.uploadId} className="flex items-start gap-3 px-3 py-2">
                                <Thumb url={v.posterUrl} />
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium" title={v.filename}>{v.filename}</div>
                                    <div className="line-clamp-2 break-all font-mono text-xs text-muted-foreground" title={v.processingError ?? undefined}>
                                        {v.processingError ?? "No error recorded"}
                                    </div>
                                </div>
                                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{elapsed(v.since)} ago</span>
                                <RetryButton uploadId={v.uploadId} filename={v.filename} />
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}

// Re-runs transcoding for a FAILED video. The row moves to the queue on the
// next report refresh, which this triggers right away.
function RetryButton({ uploadId, filename }: { uploadId: string; filename: string }) {
    const qc = useQueryClient();
    const retry = useMutation({
        mutationFn: () => adminApi.retryTranscode(uploadId),
        onSuccess: () => {
            toast.success("Transcoding queued again", { description: filename });
            void qc.invalidateQueries({ queryKey: ["report"] });
        },
        onError: (err) => toast.error("Couldn't retry", { description: err instanceof Error ? err.message : String(err) }),
    });
    return (
        <Button size="sm" variant="outline" className="h-7 shrink-0" disabled={retry.isPending} onClick={() => retry.mutate()}>
            {retry.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Retry
        </Button>
    );
}

// 16:9 poster thumbnail; an empty tile keeps rows aligned when there is none.
function Thumb({ url }: { url: string | null }) {
    // remembers which URL failed, so a freshly signed one is tried again
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    return (
        <span className="h-6 w-[43px] shrink-0 overflow-hidden rounded bg-muted">
            {url && url !== failedUrl && (
                <img src={url} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailedUrl(url)} />
            )}
        </span>
    );
}
