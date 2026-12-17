import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import UploadMonitoring from "@/components/monitoring/UploadMonitoring";

export const monitoringRoute = createRoute({
    path: "/monitoring",
    getParentRoute: () => rootRoute,
    component: UploadMonitoring,
});
