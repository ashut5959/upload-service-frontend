import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import VerifyEmailPage from "@/components/auth/VerifyEmailPage";

export const verifyEmailRoute = createRoute({
    path: "/verify-email",
    getParentRoute: () => rootRoute,
    // The one-time token from the email link.
    validateSearch: (search: Record<string, unknown>): { token?: string } => ({
        token: typeof search.token === "string" ? search.token : undefined,
    }),
    component: VerifyEmailPage,
});
