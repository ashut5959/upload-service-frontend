import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { VideoGrid } from "@/components/videos/VideoGrid";
import { ContinueWatching } from "@/components/videos/ContinueWatching";

export const videosRoute = createRoute({
    path: "/videos",
    getParentRoute: () => rootRoute,
    component: () => (
        <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-6">
            <h1 className="text-2xl font-semibold tracking-tight">Videos</h1>
            <ContinueWatching />
            <VideoGrid />
        </div>
    ),
});
