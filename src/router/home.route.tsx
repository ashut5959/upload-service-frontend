import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { HomePage } from "@/components/videos/HomePage";

export const homeRoute = createRoute({
    path: "/",
    getParentRoute: () => rootRoute,
    component: HomePage,
});
