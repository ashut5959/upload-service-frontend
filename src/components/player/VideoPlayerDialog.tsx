import { useRef } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { hlsMasterUrl } from "@/services/upload.api";
import { useHls } from "@/hooks/useHls";
import { QualityPicker } from "./QualityPicker";

export type PlayableVideo = { uploadId: string; uploadToken: string; fileName: string; posterUrl?: string | null };

function HlsPlayer({ video }: { video: PlayableVideo }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const { qualities, selected, chooseQuality, playingLabel, error, loading } = useHls(
        videoRef,
        hlsMasterUrl(video.uploadId),
        { token: video.uploadToken }
    );

    return (
        <div className="flex flex-col gap-3">
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
                <video ref={videoRef} controls playsInline poster={video.posterUrl ?? undefined} className="size-full" />
                {loading && !error && (
                    <div className="absolute inset-0 flex items-center justify-center text-white/80">
                        <Loader2 className="size-8 animate-spin" />
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white">
                        <AlertCircle className="size-6 text-red-400" />
                        {error}
                    </div>
                )}
            </div>
            <QualityPicker qualities={qualities} selected={selected} onChoose={chooseQuality} playingLabel={playingLabel} />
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
