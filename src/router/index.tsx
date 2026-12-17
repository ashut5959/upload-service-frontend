import { createRouter } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { homeRoute } from "./home.route";
import { uploadRoute } from "./upload.route";
import { monitoringRoute } from "./monitoring.route";

// Build route tree
const routeTree = rootRoute.addChildren([
    homeRoute,
    uploadRoute,
    monitoringRoute,
]);

export const router = createRouter({ routeTree });

// Required by TanStack (declare router type for TS)
declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
