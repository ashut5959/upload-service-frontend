import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import ResetPasswordPage from "@/components/auth/ResetPasswordPage";

export const resetPasswordRoute = createRoute({
    path: "/reset-password",
    getParentRoute: () => rootRoute,
    // The one-time token from the email link.
    validateSearch: (search: Record<string, unknown>): { token?: string } => ({
        token: typeof search.token === "string" ? search.token : undefined,
    }),
    component: ResetPasswordPage,
});
