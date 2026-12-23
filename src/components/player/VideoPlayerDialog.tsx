import { useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { hlsMasterUrl } from "@/services/upload.api";
import { useHls } from "@/hooks/useHls";
import { PlayerControls } from "./PlayerControls";

export type PlayableVideo = { uploadId: string; uploadToken: string; fileName: string; posterUrl?: string | null };

function HlsPlayer({ video }: { video: PlayableVideo }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    // State, not a ref: the controls portal their menu into it while rendering.
    const [container, setContainer] = useState<HTMLDivElement | null>(null);
    const { qualities, selected, chooseQuality, playingLabel, error, loading } = useHls(
        videoRef,
        hlsMasterUrl(video.uploadId),
        { token: video.uploadToken }
    );

    return (
        <div
            ref={setContainer}
            className="relative aspect-video overflow-hidden rounded-lg bg-black [&:fullscreen]:rounded-none"
        >
            <video ref={videoRef} playsInline poster={video.posterUrl ?? undefined} className="size-full" />
            {error ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white">
                    <AlertCircle className="size-6 text-red-400" />
                    {error}
                </div>
            ) : (
                <PlayerControls
                    videoRef={videoRef}
                    container={container}
                    qualities={qualities}
                    selectedQuality={selected}
                    onChooseQuality={chooseQuality}
                    playingLabel={playingLabel}
                    // Not every video has them (older ones); a 404 just means no previews.
                    thumbnailsPath={`/videos/${video.uploadId}/thumbnails.vtt`}
                    token={video.uploadToken}
                    loading={loading}
                />
            )}
        </div>
    );
}

export function VideoPlayerDialog({ video, onClose }: { video: PlayableVideo | null; onClose: () => void }) {
    return (
        <Dialog open={!!video} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-3xl">
                {video && (
                    <>
                        <DialogHeader>
                            <DialogTitle title={video.fileName}>{video.fileName}</DialogTitle>
                            <DialogDescription>Adaptive HLS stream</DialogDescription>
                        </DialogHeader>
                        {/* keyed so switching videos builds a fresh player */}
                        <HlsPlayer key={video.uploadId} video={video} />
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
