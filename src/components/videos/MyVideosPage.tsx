import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertCircle, Eye, Loader2, MoreVertical, Pencil, Play, Trash2, Upload, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClock, formatTimeAgo, formatViews } from "@/lib/format";
import { deleteUpload } from "@/services/upload.api";
import { listMyVideos, type MyVideo } from "@/services/video.api";
import { VideoDetailsDialog } from "./VideoDetailsDialog";
import { VISIBILITY_META } from "./visibility";
import { useLoadMoreSentinel } from "./useVideoFeed";

const MY_VIDEOS_KEY = ["videos", "mine"] as const;
// While a video is still being transcoded, refresh the list this often.
const PROCESSING_POLL_MS = 5000;

// Still changing on the server: being checked after upload, or being transcoded.
const isProcessing = (v: MyVideo) =>
    v.state === "STAGED" ||
    v.state === "VALIDATING" ||
    v.processingState === "PENDING" ||
    v.processingState === "TRANSCODING";

function useMyVideos() {
    return useInfiniteQuery({
        queryKey: MY_VIDEOS_KEY,
        queryFn: ({ pageParam, signal }) => listMyVideos(pageParam, signal),
        initialPageParam: null as string | null,
        getNextPageParam: (last) => last.nextCursor,
        refetchInterval: (query) =>
            query.state.data?.pages.some((p) => p.items.some(isProcessing)) ? PROCESSING_POLL_MS : false,
    });
}

function StatusBadge({ video }: { video: MyVideo }) {
    if (video.state === "STAGED" || video.state === "VALIDATING") {
        return (
            <Badge variant="secondary">
                <Loader2 className="size-3 animate-spin" />
                Checking upload
            </Badge>
        );
    }
    if (video.state === "VALIDATION_FAILED") return <Badge variant="destructive">Upload rejected</Badge>;
    switch (video.processingState) {
        case "READY":
            return null;
        case "PENDING":
            return <Badge variant="secondary">Waiting to process</Badge>;
        case "TRANSCODING":
            return (
                <Badge variant="secondary">
                    <Loader2 className="size-3 animate-spin" />
                    Processing{video.processingProgress !== null && ` ${video.processingProgress}%`}
                </Badge>
            );
        case "FAILED":
            return <Badge variant="destructive">Processing failed</Badge>;
        default: // NONE, SKIPPED (automatic processing turned off)
            return <Badge variant="outline">Not processed</Badge>;
    }
}

function Thumbnail({ video }: { video: MyVideo }) {
    const ready = video.processingState === "READY";
    const image = (
        <div className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-48">
            {video.posterUrl ? (
                <img src={video.posterUrl} alt="" loading="lazy" className="size-full object-cover" />
            ) : (
                <div className="flex size-full items-center justify-center text-muted-foreground">
                    {isProcessing(video) ? <Loader2 className="size-6 animate-spin" /> : <VideoOff className="size-6" />}
                </div>
            )}
            {video.durationSec !== null && (
                <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1 py-0.5 text-xs font-medium text-white tabular-nums">
                    {formatClock(video.durationSec)}
                </span>
            )}
        </div>
    );
    if (!ready) return image;
    return (
        <Link to="/watch/$videoId" params={{ videoId: video.videoId }} aria-label={`Watch ${video.title}`}>
            {image}
        </Link>
    );
}

function VideoRow({ video, onEdit, onDelete }: { video: MyVideo; onEdit: () => void; onDelete: () => void }) {
    const visibility = VISIBILITY_META[video.visibility];
    const ready = video.processingState === "READY";
    return (
        <li className="flex items-start gap-4 py-4">
            <Thumbnail video={video} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {ready ? (
                    <Link
                        to="/watch/$videoId"
                        params={{ videoId: video.videoId }}
                        className="line-clamp-2 font-medium leading-snug hover:underline"
                        title={video.title}
                    >
                        {video.title}
                    </Link>
                ) : (
                    <span className="line-clamp-2 font-medium leading-snug" title={video.title}>
                        {video.title}
                    </span>
                )}
                {video.description && (
                    <p className="line-clamp-1 text-sm text-muted-foreground">{video.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <Badge variant="secondary" title={visibility.hint}>
                        <visibility.icon className="size-3" />
                        {visibility.label}
                    </Badge>
                    <StatusBadge video={video} />
                    <span className="flex items-center gap-1">
                        <Eye className="size-3.5" />
                        {formatViews(video.viewCount)}
                    </span>
                    {video.createdAt && <span>· {formatTimeAgo(video.createdAt)}</span>}
                </div>
            </div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Actions for ${video.title}`}>
                        <MoreVertical />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    {ready && (
                        <DropdownMenuItem asChild>
                            <Link to="/watch/$videoId" params={{ videoId: video.videoId }}>
                                <Play /> Watch
                            </Link>
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={onEdit}>
                        <Pencil /> Edit details
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                        <Trash2 /> Delete
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </li>
    );
}

function DeleteDialog({ video, onClose }: { video: MyVideo | null; onClose: () => void }) {
    const queryClient = useQueryClient();
    const remove = useMutation({
        mutationFn: (v: MyVideo) => deleteUpload(v.videoId),
        onSuccess: () => {
            toast.success("Video deleted");
            void queryClient.invalidateQueries({ queryKey: ["videos"] });
            onClose();
        },
        onError: (err) => toast.error("Could not delete the video", { description: err.message }),
    });

    return (
        <Dialog open={video !== null} onOpenChange={(open) => !open && !remove.isPending && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Delete this video?</DialogTitle>
                    <DialogDescription>
                        “{video?.title}” and its stream are removed for everyone. This can't be undone.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={onClose} disabled={remove.isPending}>
                        Cancel
                    </Button>
                    <Button variant="destructive" onClick={() => video && remove.mutate(video)} disabled={remove.isPending}>
                        {remove.isPending && <Loader2 className="animate-spin" />}
                        Delete
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// "My videos": everything the signed-in user uploaded, any visibility or state,
// with edit and delete. Signed-in only (the auth gate sends others to /login).
export function MyVideosPage() {
    const { data, status, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useMyVideos();
    const [editing, setEditing] = useState<MyVideo | null>(null);
    const [deleting, setDeleting] = useState<MyVideo | null>(null);

    const sentinel = useLoadMoreSentinel(
        () => {
            if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        },
        status === "success" && hasNextPage,
        data?.pages.length
    );

    const videos = data?.pages.flatMap((p) => p.items) ?? [];

    return (
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">My videos</h1>
                <Button asChild>
                    <Link to="/upload">
                        <Upload /> Upload
                    </Link>
                </Button>
            </div>

            {status === "pending" && (
                <ul className="divide-y" aria-busy="true" aria-label="Loading your videos">
                    {Array.from({ length: 5 }, (_, i) => (
                        <li key={i} className="flex gap-4 py-4">
                            <Skeleton className="aspect-video w-40 rounded-lg sm:w-48" />
                            <div className="flex flex-1 flex-col gap-2">
                                <Skeleton className="h-4 w-2/3" />
                                <Skeleton className="h-4 w-1/3" />
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {status === "error" && (
                <div className="flex flex-col items-center gap-3 py-24 text-center">
                    <AlertCircle className="size-8 text-destructive" />
                    <p className="font-medium">Could not load your videos</p>
                    <p className="max-w-md text-sm text-muted-foreground">{error.message}</p>
                    <Button variant="outline" onClick={() => void refetch()}>
                        Try again
                    </Button>
                </div>
            )}

            {status === "success" && videos.length === 0 && (
                <div className="flex flex-col items-center gap-3 py-24 text-center">
                    <VideoOff className="size-8 text-muted-foreground" />
                    <p className="font-medium">You haven't uploaded any videos yet</p>
                    <Button asChild>
                        <Link to="/upload">
                            <Upload /> Upload a video
                        </Link>
                    </Button>
                </div>
            )}

            {videos.length > 0 && (
                <>
                    <ul className="divide-y">
                        {videos.map((v) => (
                            <VideoRow
                                key={v.videoId}
                                video={v}
                                onEdit={() => setEditing(v)}
                                onDelete={() => setDeleting(v)}
                            />
                        ))}
                    </ul>
                    <div ref={sentinel} className="flex justify-center py-6">
                        {isFetchingNextPage && <Loader2 className="size-6 animate-spin text-muted-foreground" />}
                    </div>
                </>
            )}

            {editing && (
                <VideoDetailsDialog
                    uploadId={editing.videoId}
                    open
                    onOpenChange={(open) => !open && setEditing(null)}
                />
            )}
            <DeleteDialog video={deleting} onClose={() => setDeleting(null)} />
        </div>
    );
}
