import { useState } from "react";
import { UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";

export function UploadDropzone({ onFiles }: { onFiles: (f: File[]) => void }) {
    const [isDragging, setIsDragging] = useState(false);

    return (
        <label
            onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                onFiles(Array.from(e.dataTransfer.files));
            }}
            className={cn(
                "flex w-full cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
                isDragging
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/30 hover:border-primary/40 hover:bg-muted/50"
            )}
        >
            <div
                className={cn(
                    "flex size-12 items-center justify-center rounded-full bg-background shadow-sm ring-1 ring-border transition-transform",
                    isDragging && "scale-110"
                )}
            >
                <UploadCloud
                    className={cn(
                        "size-6 transition-colors",
                        isDragging ? "text-primary" : "text-muted-foreground"
                    )}
                />
            </div>

            <div className="space-y-1">
                <p className="text-sm font-medium">
                    {isDragging ? "Drop files to upload" : "Drag & drop files here"}
                </p>
                <p className="text-xs text-muted-foreground">or click to browse from your device</p>
            </div>

            <span className="text-xs text-muted-foreground">
                Large files are uploaded in chunks and can be paused &amp; resumed
            </span>

            <input
                type="file"
                multiple
                hidden
                onChange={(e) => onFiles(Array.from(e.target.files || []))}
            />
        </label>
    );
}
