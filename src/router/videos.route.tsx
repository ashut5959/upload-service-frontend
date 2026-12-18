import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { VideosPage } from "@/components/videos/VideosPage";

export const videosRoute = createRoute({
    path: "/videos",
    getParentRoute: () => rootRoute,
    // ?q= is the search; absent or empty means the whole feed.
    validateSearch: (search: Record<string, unknown>): { q?: string } => {
        const q = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
        return q ? { q } : {};
    },
    component: VideosPage,
});
