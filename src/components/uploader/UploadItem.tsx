import { useState, type ComponentType } from "react";
import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Clapperboard,
    File,
    FileArchive,
    FileAudio,
    FileCode,
    FileImage,
    FileSpreadsheet,
    FileText,
    FileVideo,
    Loader2,
    Pause,
    PauseCircle,
    Pencil,
    Play,
    PlayCircle,
    RotateCcw,
    ShieldCheck,
    Trash2,
    XCircle,
    Zap,
} from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Progress } from "../ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { cn } from "@/lib/utils";
import { formatBytes, formatDuration } from "@/lib/format";
import type { UploadUIItem } from "./useUploaderManager";
import { VideoDetailsDialog } from "../videos/VideoDetailsDialog";

type BadgeVariant = "secondary" | "info" | "warning" | "success" | "destructive";
type ProgressVariant = "default" | "success" | "warning" | "destructive";

const STATUS_CONFIG: Record<
    UploadUIItem["status"],
    { label: string; badge: BadgeVariant; progress: ProgressVariant; icon: ComponentType<{ className?: string }>; spin?: boolean }
> = {
    queued: { label: "Queued", badge: "secondary", progress: "default", icon: Clock },
    hashing: { label: "Verifying", badge: "info", progress: "default", icon: Loader2, spin: true },
    uploading: { label: "Uploading", badge: "info", progress: "default", icon: Loader2, spin: true },
    paused: { label: "Paused", badge: "warning", progress: "warning", icon: PauseCircle },
    completed: { label: "Completed", badge: "success", progress: "success", icon: CheckCircle2 },
    failed: { label: "Failed", badge: "destructive", progress: "destructive", icon: AlertCircle },
    canceled: { label: "Canceled", badge: "secondary", progress: "default", icon: XCircle },
};

const FILE_VISUALS: { extensions: string[]; icon: ComponentType<{ className?: string }>; className: string }[] = [
    { extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "heic"], icon: FileImage, className: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
    { extensions: ["mp4", "mov", "avi", "mkv", "webm"], icon: FileVideo, className: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
    { extensions: ["mp3", "wav", "flac", "aac", "ogg"], icon: FileAudio, className: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
    { extensions: ["zip", "rar", "7z", "tar", "gz"], icon: FileArchive, className: "bg-orange-500/10 text-orange-600 dark:text-orange-400" },
    { extensions: ["js", "ts", "tsx", "jsx", "py", "go", "rs", "java", "json", "yml", "yaml", "css", "html"], icon: FileCode, className: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
    { extensions: ["xls", "xlsx", "csv"], icon: FileSpreadsheet, className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    { extensions: ["pdf", "doc", "docx", "txt", "md"], icon: FileText, className: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
];

function getFileVisual(name: string) {
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    const match = FILE_VISUALS.find((v) => v.extensions.includes(ext));
    return match ?? { icon: File, className: "bg-muted text-muted-foreground" };
}

type PipelineView = {
    label: string;
    badge: BadgeVariant;
    icon: ComponentType<{ className?: string }>;
    spin?: boolean;
    detail?: string;
};

// What happens on the server after the bytes are in: verification, then (for
// videos) transcoding to HLS. Null when there is nothing to show.
function pipelineView(item: UploadUIItem): PipelineView | null {
    if (item.status !== "completed" || !item.uploadToken) return null;
    if (item.trackingLost) {
        return { label: "Status unavailable", badge: "secondary", icon: AlertCircle, detail: "The server no longer recognises this upload." };
    }

    const s = item.server;
    if (!s || s.state === "STAGED" || s.state === "VALIDATING" || s.state === "UPLOADING" || s.state === "INIT") {
        return { label: "Verifying on server", badge: "info", icon: Loader2, spin: true, detail: "Checking size and checksum, then moving to permanent storage." };
    }
    if (s.state === "VALIDATION_FAILED" || s.state === "FAILED") {
        return { label: "Verification failed", badge: "destructive", icon: AlertCircle, detail: "The server rejected the file after upload." };
    }
    if (s.state === "CANCELED") return { label: "Canceled on server", badge: "secondary", icon: XCircle };

    switch (s.processing) {
        case "NONE":
            return { label: "Stored", badge: "success", icon: ShieldCheck, detail: "Verified and stored." };
        case "PENDING":
            return { label: "Waiting to transcode", badge: "secondary", icon: Clock, detail: "Queued for HLS conversion." };
        case "TRANSCODING":
            return {
                label: s.stage === "downloading" ? "Preparing" : s.stage === "uploading" ? "Publishing" : "Transcoding",
                badge: "info",
                icon: Loader2,
                spin: true,
                detail:
                    s.stage === "downloading"
                        ? "Fetching the source file for conversion."
                        : s.stage === "uploading"
                          ? "Saving the HLS stream."
                          : "Converting to 1080p / 720p / 480p / 360p HLS.",
            };
        case "READY":
            return { label: "Ready to stream", badge: "success", icon: Clapperboard };
        case "FAILED":
            return { label: "Transcoding failed", badge: "destructive", icon: AlertCircle, detail: s.processingError ?? undefined };
        case "SKIPPED":
            return { label: "Stored, not transcoded", badge: "secondary", icon: ShieldCheck, detail: "Automatic transcoding is off in Settings → Video quality." };
    }
}

function ActionButton({
    label,
    icon: Icon,
    onClick,
    variant = "outline",
}: {
    label: string;
    icon: ComponentType<{ className?: string }>;
    onClick: () => void;
    variant?: "outline" | "destructive";
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button size="icon-sm" variant={variant} onClick={onClick} aria-label={label}>
                    <Icon className="size-4" />
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

export function UploadItem({
    item,
    onStart,
    onPause,
    onResume,
    onCancel,
    onAttachFile,
    onPlay,
}: {
    item: UploadUIItem;
    onStart: () => void;
    onPause: () => void;
    onResume: () => void;
    onCancel: () => void;
    onAttachFile: (file: File) => void;
    onPlay: () => void;
}) {
    const status = STATUS_CONFIG[item.status];
    const pipeline = pipelineView(item);
    const canPlay = item.server?.processing === "READY" && !item.trackingLost;
    const visual = getFileVisual(item.fileName);
    const StatusIcon = status.icon;
    // The URL is signed and can expire before the next status refresh.
    const [posterFailed, setPosterFailed] = useState<string | null>(null);
    const poster = item.server?.posterUrl && posterFailed !== item.server.posterUrl ? item.server.posterUrl : null;
    // Title, description and visibility: editable once the server has the file.
    const canEditDetails =
        !!item.uploadId && !!item.uploadToken && !item.trackingLost && item.server?.state === "COMPLETED";
    const [editing, setEditing] = useState(false);

    return (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    {poster ? (
                        <button
                            type="button"
                            onClick={canPlay ? onPlay : undefined}
                            disabled={!canPlay}
                            aria-label={canPlay ? `Play ${item.fileName}` : undefined}
                            className="group relative h-10 w-[72px] shrink-0 overflow-hidden rounded-lg bg-muted disabled:cursor-default"
                        >
                            <img
                                src={poster}
                                alt=""
                                loading="lazy"
                                className="size-full object-cover"
                                onError={() => setPosterFailed(poster)}
                            />
                            {canPlay && (
                                <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                                    <Play className="size-4 fill-white text-white" />
                                </span>
                            )}
                        </button>
                    ) : (
                        <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", visual.className)}>
                            <visual.icon className="size-5" />
                        </div>
                    )}

                    <div className="min-w-0">
                        <div className="truncate text-sm font-medium" title={item.fileName}>
                            {item.fileName}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                            <span>{formatBytes(item.fileSize)}</span>
                            <Badge variant={status.badge}>
                                <StatusIcon className={cn("size-3", status.spin && "animate-spin")} />
                                {status.label}
                            </Badge>
                        </div>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                    {canPlay && <ActionButton label="Play video" icon={PlayCircle} onClick={onPlay} />}
                    {canEditDetails && <ActionButton label="Edit details" icon={Pencil} onClick={() => setEditing(true)} />}
                    {item.status === "queued" && !item.needsFile && <ActionButton label="Start now" icon={Play} onClick={onStart} />}
                    {item.status === "uploading" && <ActionButton label="Pause" icon={Pause} onClick={onPause} />}
                    {item.status === "paused" && !item.needsFile && (
                        <ActionButton label="Resume" icon={Play} onClick={onResume} />
                    )}
                    {item.status === "failed" && !item.needsFile && <ActionButton label="Retry" icon={RotateCcw} onClick={onStart} />}
                    <ActionButton
                        label={item.status === "completed" && item.uploadToken ? "Delete" : "Remove"}
                        icon={Trash2}
                        variant="destructive"
                        onClick={onCancel}
                    />
                </div>
            </div>

            {item.needsFile ? (
                <div className="flex items-center gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span className="flex-1">Reattach this file to resume the upload</span>
                    <Button size="sm" variant="secondary" asChild>
                        <label className="cursor-pointer">
                            Attach file
                            <input
                                type="file"
                                hidden
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = "";
                                    if (file) onAttachFile(file);
                                }}
                            />
                        </label>
                    </Button>
                </div>
            ) : (
                <div className="space-y-1.5">
                    <Progress
                        value={item.progress}
                        variant={status.progress}
                        indeterminate={item.status === "hashing"}
                    />
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-3">
                            {item.status === "uploading" && item.speed && (
                                <span className="flex items-center gap-1">
                                    <Zap className="size-3" />
                                    {item.speed}
                                </span>
                            )}
                            {item.status === "uploading" && item.eta && (
                                <span className="flex items-center gap-1">
                                    <Clock className="size-3" />
                                    ETA {item.eta}
                                </span>
                            )}
                        </span>
                        <span className="font-medium tabular-nums">{Math.round(item.progress)}%</span>
                    </div>
                </div>
            )}

            {pipeline && (
                <div className="flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
                    <span className="shrink-0">Server</span>
                    <Badge variant={pipeline.badge}>
                        <pipeline.icon className={cn("size-3", pipeline.spin && "animate-spin")} />
                        {pipeline.label}
                    </Badge>
                    {pipeline.detail && (
                        <span className="min-w-0 truncate" title={pipeline.detail}>
                            {pipeline.detail}
                        </span>
                    )}
                    {canPlay && (
                        <Button size="sm" variant="secondary" className="ml-auto h-7" onClick={onPlay}>
                            <Play className="size-3.5" />
                            Play
                        </Button>
                    )}
                </div>
            )}

            {item.server?.processing === "TRANSCODING" && !item.trackingLost && (
                <div className="space-y-1.5">
                    <Progress value={item.server.progress ?? 0} />
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                            {item.server.etaSec != null
                                ? `About ${formatDuration(item.server.etaSec)} left`
                                : "Estimating time left…"}
                        </span>
                        <span className="font-medium tabular-nums">{item.server.progress ?? 0}%</span>
                    </div>
                </div>
            )}
            {canEditDetails && (
                <VideoDetailsDialog
                    uploadId={item.uploadId!}
                    token={item.uploadToken!}
                    open={editing}
                    onOpenChange={setEditing}
                />
            )}
        </div>
    );
}
