import { createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";
import MainLayout from "../components/layout/MainLayout";

export const rootRoute = createRootRoute({
    component: () => (
        <>
            <MainLayout />
            {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-right" />}
        </>
    ),
});
