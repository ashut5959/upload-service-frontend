import { Outlet, useRouterState } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";
import MainLayout from "./MainLayout";
import AuthGate from "../auth/AuthGate";

// Sign-in pages stand alone (and work signed out); every other page gets the
// app shell behind AuthGate.
const STANDALONE = new Set(["/login", "/forgot-password", "/reset-password", "/verify-email"]);

export default function RootLayout() {
    const standalone = useRouterState({ select: (s) => STANDALONE.has(s.location.pathname) });
    return (
        <>
            {standalone ? (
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
