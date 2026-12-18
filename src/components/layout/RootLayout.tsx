import { Outlet, useRouterState } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";
import MainLayout from "./MainLayout";
import AuthGate from "../auth/AuthGate";

// /login stands alone; every other page gets the app shell behind AuthGate.
export default function RootLayout() {
    const onLogin = useRouterState({ select: (s) => s.location.pathname === "/login" });
    return (
        <>
            {onLogin ? (
                <Outlet />
            ) : (
                <AuthGate>
                    <MainLayout />
                </AuthGate>
            )}
            {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-right" />}
        </>
    );
}
