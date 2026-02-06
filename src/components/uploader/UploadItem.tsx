// import { Button } from "@/components/ui/button";
// import { Pause, Play, Trash2 } from "lucide-react";
// import { UploadProgress } from "./UploadProgress";
// import type { UploadUIItem } from "./useUploaderManager";

import { Pause, Play, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import type { UploadUIItem } from "./useUploaderManager";
import { UploadProgress } from "./UploadProgress";

// export function UploadItem({
//     item,
//     onStart,
//     onPause,
//     onResume,
//     onCancel,
// }: {
//     item: UploadUIItem;
//     onStart: () => void;
//     onPause: () => void;
//     onResume: () => void;
//     onCancel: () => void;
// }) {
//     return (
//         <div className="p-4 border rounded-lg bg-background">
//             <div className="flex justify-between items-center">
//                 <div>
//                     <div className="font-medium">{item.file.name}</div>
//                     <div className="text-xs text-muted-foreground">
//                         {(item.file.size / 1024 / 1024).toFixed(2)} MB
//                     </div>
//                 </div>

//                 <div className="flex gap-2">
//                     {item.status === "queued" && (
//                         <Button size="sm" onClick={onStart}>Start</Button>
//                     )}
//                     {item.status === "uploading" && (
//                         <Button size="icon" variant="outline" onClick={onPause}>
//                             <Pause className="h-4 w-4" />
//                         </Button>
//                     )}
//                     {item.status === "paused" && (
//                         <Button size="icon" variant="outline" onClick={onResume}>
//                             <Play className="h-4 w-4" />
//                         </Button>
//                     )}
//                     <Button size="icon" variant="destructive" onClick={onCancel}>
//                         <Trash2 className="h-4 w-4" />
//                     </Button>
//                 </div>
//             </div>

//             <div className="mt-3">
//                 <UploadProgress value={item.progress} />
//                 <div className="text-xs text-muted-foreground mt-1 flex gap-3">
//                     <span>{item.status}</span>
//                     {item.speed && <span>{item.speed}</span>}
//                     {item.eta && <span>ETA {item.eta}</span>}
//                 </div>
//             </div>
//         </div>
//     );
// }


export function UploadItem({
    item,
    onStart,
    onPause,
    onResume,
    onCancel,
    onAttachFile, // 👈 new
}: {
    item: UploadUIItem;
    onStart: () => void;
    onPause: () => void;
    onResume: () => void;
    onCancel: () => void;
    onAttachFile: (file: File) => void;
}) {
    return (
        <div className="p-4 border rounded-lg bg-background">
            <div className="flex justify-between items-center">
                <div>
                    <div className="font-medium">
                        {item.file?.name ?? "File not attached"}
                    </div>

                    {item.file && (
                        <div className="text-xs text-muted-foreground">
                            {(item.file.size / 1024 / 1024).toFixed(2)} MB
                        </div>
                    )}

                    {item.needsFile && (
                        <div className="text-xs text-orange-500">
                            File required to resume
                        </div>
                    )}
                </div>

                <div className="flex gap-2">
                    {item.status === "queued" && (
                        <Button size="sm" onClick={onStart}>
                            Start
                        </Button>
                    )}

                    {item.status === "uploading" && (
                        <Button size="icon" variant="outline" onClick={onPause}>
                            <Pause className="h-4 w-4" />
                        </Button>
                    )}

                    {item.status === "paused" && !item.needsFile && (
                        <Button size="icon" variant="outline" onClick={onResume}>
                            <Play className="h-4 w-4" />
                        </Button>
                    )}

                    {item.needsFile && (
                        <label>
                            <input
                                type="file"
                                hidden
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) onAttachFile(file);
                                }}
                            />
                            <Button size="sm" variant="secondary">
                                Attach file
                            </Button>
                        </label>
                    )}

                    <Button size="icon" variant="destructive" onClick={onCancel}>
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="mt-3">
                <UploadProgress value={item.progress} />
                <div className="text-xs text-muted-foreground mt-1 flex gap-3">
                    <span>{item.status}</span>
                    {item.speed && <span>{item.speed}</span>}
                    {item.eta && <span>ETA {item.eta}</span>}
                </div>
            </div>
        </div>
    );
}
