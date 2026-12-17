import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import SettingsPage from "@/components/settings/SettingsPage";

export const settingsRoute = createRoute({
    path: "/settings",
    getParentRoute: () => rootRoute,
    component: SettingsPage,
});
