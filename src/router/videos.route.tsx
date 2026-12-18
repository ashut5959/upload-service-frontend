import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { VideosPage } from "@/components/videos/VideosPage";

export const videosRoute = createRoute({
    path: "/videos",
    getParentRoute: () => rootRoute,
    // ?q= is the search; absent or empty means the whole feed. ?sort= orders
    // the feed (latest when absent).
    validateSearch: (search: Record<string, unknown>): { q?: string; sort?: "popular" | "trending" } => {
        const q = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
        const sort = search.sort === "popular" || search.sort === "trending" ? search.sort : undefined;
        return { ...(q && { q }), ...(sort && { sort }) };
    },
    component: VideosPage,
});
