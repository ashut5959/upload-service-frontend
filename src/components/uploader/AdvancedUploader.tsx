import { Button } from "../ui/button";
import { UploadDropzone } from "./UploadDropzone";
import { UploadItem } from "./UploadItem";
import { useUploaderManager } from "./useUploaderManager";

export default function AdvancedUploader() {
    const { items, setItems, addFiles, startUpload, pause, resume, cancel, pauseAll, resumeAll } =
        useUploaderManager();

    return (
        <div className="space-y-6">
            <div className="flex gap-2">
                <Button variant="outline" onClick={pauseAll}>
                    Pause all
                </Button>
                <Button variant="outline" onClick={resumeAll}>
                    Resume all
                </Button>
            </div>

            <UploadDropzone onFiles={addFiles} />

            <div className="space-y-3">
                {items.map((item) => (
                    <UploadItem
                        key={item.id}
                        item={item}
                        onStart={() => startUpload(item)}
                        onPause={() => {
                            console.log(item)
                            pause(item)
                        }}
                        onResume={() => resume(item)}
                        onCancel={() => cancel(item)}
                        onAttachFile={(file) => {
                            setItems(prev =>
                                prev.map(i =>
                                    i.id === item.id
                                        ? { ...i, file, needsFile: false }
                                        : i
                                )
                            );
                        }}

                    />
                ))}
            </div>
        </div>
    );
}
