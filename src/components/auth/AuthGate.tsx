import type { ReactNode } from "react";
import { Navigate, useRouterState } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/auth/session";

// Pages anyone may open without signing in: the home page, browsing and
// watching videos (all public data, no call needs a token).
const isPublicPath = (path: string) => path === "/" || path === "/videos" || path.startsWith("/watch/");

// Sends signed-out visitors of private pages to /login and back afterwards.
export default function AuthGate({ children }: { children: ReactNode }) {
    const auth = useAuth();
    const location = useRouterState({ select: (s) => s.location });

    if (auth.status === "loading") {
        return (
            <div className="flex min-h-screen items-center justify-center text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading" />
            </div>
        );
    }
    if (auth.status === "signedOut" && !isPublicPath(location.pathname)) {
        return <Navigate to="/login" search={{ redirect: location.href }} replace />;
    }
    return <>{children}</>;
}
