import { useRef, useState } from "react";
import { Uploader } from "@/sdk/uploader";

const uploader = new Uploader({ apiBase: import.meta.env.VITE_BASE_API_URL || "http://localhost:3001", chunkSize: 5 * 1024 * 1024, concurrency: 4 });

export default function UploadExample() {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [progress, setProgress] = useState(0);
    const [uploadId, setUploadId] = useState<string | null>(null);

    const handleFile = async (file?: File) => {
        if (!file) return;
        try {
            const { uploadId } = await uploader.uploadFile(file, {
                onProgress: (percent) => setProgress(percent),
                // onPartProgress: (index, p) => console.log("part", index, p),
                onError: (e) => alert("upload error: " + String(e)),
                onComplete: (info) => {
                    setUploadId(info.uploadId);
                    alert("Upload completed: " + info.uploadId);
                },
            });
            setUploadId(uploadId);
        } catch (e) {
            console.error(e);
        }
    };

    return (
        <div>
            <input ref={inputRef} type="file" onChange={(e) => handleFile(e.target.files?.[0] ?? undefined)} />
            <div>Progress: {progress}%</div>
            <div>
                <button onClick={() => uploadId && uploader.pause(uploadId)}>Pause</button>
                <button
                    onClick={() => {
                        if (!uploadId) return alert("no upload id");
                        // you need to pass the same File object to resume (browser requirement)
                        // uploader.resume(uploadId, file)
                        alert("Call uploader.resume(uploadId, file) with same File object to resume");
                    }}
                >
                    Resume (demo)
                </button>
                <button
                    onClick={() => {
                        if (!uploadId) return;
                        uploader.cancel(uploadId);
                        setProgress(0);
                        setUploadId(null);
                        alert("Upload canceled!");
                    }}
                >
                    Cancel
                </button>
            </div>
        </div>
    );
}
