import { useMemo, useState } from "react";
import { ListChecks, Loader2, Pause, Play, RotateCcw, Trash2, UploadCloud } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { Progress } from "../ui/progress";
import { UploadDropzone } from "./UploadDropzone";
import { UploadItem } from "./UploadItem";
import { useUploaderManager, type UploadUIItem } from "./useUploaderManager";
import { formatBytes } from "@/lib/format";
import { VideoPlayerDialog, type PlayableVideo } from "../player/VideoPlayerDialog";

export default function AdvancedUploader() {
    const {
        items,
        setItems,
        addFiles,
        attachFile,
        startUpload,
        pause,
        resume,
        cancel,
        deleteFromServer,
        retryAllFailed,
        pauseAll,
        resumeAll,
    } = useUploaderManager();
    const [confirmDelete, setConfirmDelete] = useState<UploadUIItem | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [playing, setPlaying] = useState<PlayableVideo | null>(null);

    const stats = useMemo(() => {
        const completed = items.filter((i) => i.status === "completed").length;
        const failed = items.filter((i) => i.status === "failed").length;
        const active = items.filter((i) => i.status === "uploading" || i.status === "hashing").length;
        const paused = items.filter((i) => i.status === "paused").length;
        const totalBytes = items.reduce((sum, i) => sum + i.fileSize, 0);
        const uploadedBytes = items.reduce(
            (sum, i) => sum + (i.fileSize * Math.min(i.progress, 100)) / 100,
            0
        );
        const overallProgress = totalBytes > 0 ? Math.round((uploadedBytes / totalBytes) * 100) : 0;

        return { total: items.length, completed, failed, active, paused, totalBytes, overallProgress };
    }, [items]);

    const clearCompleted = () => setItems((prev) => prev.filter((i) => i.status !== "completed"));

    return (
        <div className="space-y-6">
            <UploadDropzone onFiles={addFiles} />

            {stats.total > 0 && (
                <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <ListChecks className="size-5" />
                        </div>
                        <div>
                            <div className="text-sm font-medium">
                                {stats.total} file{stats.total === 1 ? "" : "s"} · {formatBytes(stats.totalBytes)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {stats.completed} completed
                                {stats.failed > 0 && ` · ${stats.failed} failed`}
                                {stats.active > 0 && ` · ${stats.active} in progress`}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="outline" onClick={pauseAll} disabled={stats.active === 0}>
                            <Pause className="size-4" />
                            Pause all
                        </Button>
                        <Button size="sm" variant="outline" onClick={resumeAll} disabled={stats.paused === 0}>
                            <Play className="size-4" />
                            Resume all
                        </Button>
                        {stats.failed > 0 && (
                            <Button size="sm" variant="outline" onClick={retryAllFailed}>
                                <RotateCcw className="size-4" />
                                Retry failed
                            </Button>
                        )}
                        {stats.completed > 0 && (
                            <Button size="sm" variant="ghost" onClick={clearCompleted}>
                                <Trash2 className="size-4" />
                                Clear completed
                            </Button>
                        )}
                    </div>
                </div>
            )}

            {stats.active > 0 && (
                <div className="space-y-1.5 rounded-xl border bg-card p-4">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Overall progress</span>
                        <span className="font-medium tabular-nums">{stats.overallProgress}%</span>
                    </div>
                    <Progress value={stats.overallProgress} />
                </div>
            )}

            {stats.total === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-12 text-center">
                    <UploadCloud className="size-8 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Your uploads will appear here</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item) => (
                        <UploadItem
                            key={item.id}
                            item={item}
                            onStart={() => startUpload(item)}
                            onPause={() => pause(item)}
                            onResume={() => resume(item)}
                            onCancel={() =>
                                // finished uploads exist on the server: ask what "remove" should mean
                                item.status === "completed" && item.uploadId && item.uploadToken
                                    ? setConfirmDelete(item)
                                    : cancel(item)
                            }
                            onAttachFile={(file) => attachFile(item, file)}
                            onPlay={() =>
                                item.uploadId &&
                                item.uploadToken &&
                                setPlaying({
                                    uploadId: item.uploadId,
                                    uploadToken: item.uploadToken,
                                    fileName: item.fileName,
                                    posterUrl: item.server?.posterUrl,
                                })
                            }
                        />
                    ))}
                </div>
            )}

            <VideoPlayerDialog video={playing} onClose={() => setPlaying(null)} />

            <Dialog open={!!confirmDelete} onOpenChange={(open) => !open && !deleting && setConfirmDelete(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Delete {confirmDelete?.fileName}?</DialogTitle>
                        <DialogDescription>
                            This deletes the file from the server, along with its video stream and thumbnail. It
                            cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button variant="ghost" disabled={deleting} onClick={() => setConfirmDelete(null)}>
                            Keep
                        </Button>
                        <Button
                            variant="outline"
                            disabled={deleting}
                            onClick={() => {
                                if (confirmDelete) cancel(confirmDelete);
                                setConfirmDelete(null);
                            }}
                        >
                            Remove from list only
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={deleting}
                            onClick={async () => {
                                if (!confirmDelete) return;
                                setDeleting(true);
                                await deleteFromServer(confirmDelete);
                                setDeleting(false);
                                setConfirmDelete(null);
                            }}
                        >
                            {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                            Delete
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
