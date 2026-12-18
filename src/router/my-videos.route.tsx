import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { MyVideosPage } from "@/components/videos/MyVideosPage";

// Signed-in only: not a public path, so the auth gate sends visitors to /login.
export const myVideosRoute = createRoute({
    path: "/my-videos",
    getParentRoute: () => rootRoute,
    component: MyVideosPage,
});
