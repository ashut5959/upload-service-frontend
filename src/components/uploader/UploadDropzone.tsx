import { UploadCloud } from "lucide-react";

export function UploadDropzone({ onFiles }: { onFiles: (f: File[]) => void }) {
    return (
        <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault();
                onFiles(Array.from(e.dataTransfer.files));
            }}
            className="border-2 w-full border-dashed rounded-lg p-8 text-center bg-muted/30 cursor-pointer"
        >
            <UploadCloud className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
                Drag & drop files here or click to select
            </p>

            <input
                type="file"
                multiple
                hidden
                onChange={(e) => onFiles(Array.from(e.target.files || []))}
            />
        </label>

    );
}
