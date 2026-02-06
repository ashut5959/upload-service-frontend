import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";

export const homeRoute = createRoute({
    path: "/",
    getParentRoute: () => rootRoute,
    component: () => <div className="p-6 text-2xl">Home Page</div>,
});
