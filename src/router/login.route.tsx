import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import LoginPage from "@/components/auth/LoginPage";

export const loginRoute = createRoute({
    path: "/login",
    getParentRoute: () => rootRoute,
    // Where to go after signing in (set by AuthGate).
    validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
        redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    }),
    component: LoginPage,
});
