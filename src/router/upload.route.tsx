import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
// import FileUploader from "@/components/UploadsExample";
import AdvancedUploader from "@/components/uploader/AdvancedUploader";

export const uploadRoute = createRoute({
    path: "/upload",
    getParentRoute: () => rootRoute,
    component: () => (
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight">Upload files</h1>
                <p className="text-sm text-muted-foreground">
                    Drag in files or browse to start a resumable, chunked upload.
                </p>
            </div>
            <AdvancedUploader />
        </div>
    ),
});
