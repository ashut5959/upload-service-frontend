import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
// import FileUploader from "@/components/UploadsExample";
import AdvancedUploader from "@/components/uploader/AdvancedUploader";

export const uploadRoute = createRoute({
    path: "/upload",
    getParentRoute: () => rootRoute,
    component: () => (
        <div className="p-6">
            <h1 className="text-2xl mb-4">Upload File</h1>
            <AdvancedUploader />
        </div>
    ),
});
