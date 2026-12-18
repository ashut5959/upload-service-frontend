import { createRouter } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { homeRoute } from "./home.route";
import { uploadRoute } from "./upload.route";
import { monitoringRoute } from "./monitoring.route";
import { videosRoute } from "./videos.route";
import { watchRoute } from "./watch.route";
import { settingsRoute } from "./settings.route";
import { loginRoute } from "./login.route";

// Build route tree
const routeTree = rootRoute.addChildren([
    homeRoute,
    uploadRoute,
    monitoringRoute,
    videosRoute,
    watchRoute,
    settingsRoute,
    loginRoute,
]);

export const router = createRouter({ routeTree });

// Required by TanStack (declare router type for TS)
declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
