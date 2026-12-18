import { createRouter } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { homeRoute } from "./home.route";
import { uploadRoute } from "./upload.route";
import { monitoringRoute } from "./monitoring.route";
import { videosRoute } from "./videos.route";
import { watchRoute } from "./watch.route";
import { myVideosRoute } from "./my-videos.route";
import { settingsRoute } from "./settings.route";
import { loginRoute } from "./login.route";
import { forgotPasswordRoute } from "./forgot-password.route";
import { resetPasswordRoute } from "./reset-password.route";
import { verifyEmailRoute } from "./verify-email.route";

// Build route tree
const routeTree = rootRoute.addChildren([
    homeRoute,
    uploadRoute,
    monitoringRoute,
    videosRoute,
    watchRoute,
    myVideosRoute,
    settingsRoute,
    loginRoute,
    forgotPasswordRoute,
    resetPasswordRoute,
    verifyEmailRoute,
]);

export const router = createRouter({ routeTree });

// Required by TanStack (declare router type for TS)
declare module "@tanstack/react-router" {
    interface Register {
        router: typeof router;
    }
}
