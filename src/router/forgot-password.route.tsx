import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import ForgotPasswordPage from "@/components/auth/ForgotPasswordPage";

export const forgotPasswordRoute = createRoute({
    path: "/forgot-password",
    getParentRoute: () => rootRoute,
    component: ForgotPasswordPage,
});
