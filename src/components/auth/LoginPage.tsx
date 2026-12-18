import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearch } from "@tanstack/react-router";
import { Loader2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthError, login, register, useAuth } from "@/auth/session";

type Mode = "signIn" | "signUp";

// Only same-app paths, so ?redirect= can't send people to another site.
const safeRedirect = (r: string | undefined) => (r && r.startsWith("/") && !r.startsWith("//") ? r : "/");

export default function LoginPage() {
    const auth = useAuth();
    const { redirect } = useSearch({ from: "/login" });
    const [mode, setMode] = useState<Mode>("signIn");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [displayName, setDisplayName] = useState("");
    const [rememberMe, setRememberMe] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (auth.status === "signedIn") return <Navigate to={safeRedirect(redirect)} replace />;

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            if (mode === "signIn") await login(email, password, rememberMe);
            else await register(email, password, displayName);
        } catch (err) {
            setError(err instanceof AuthError ? err.message : "Can't reach the sign-in service. Try again.");
        } finally {
            setBusy(false);
        }
    }

    const signUp = mode === "signUp";

    return (
        <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
            <div className="w-full max-w-sm rounded-xl border bg-background p-6 shadow-sm">
                <div className="mb-6 flex flex-col items-center gap-2 text-center">
                    <UploadCloud className="h-8 w-8 text-primary" />
                    <h1 className="text-xl font-semibold">{signUp ? "Create your account" : "Sign in"}</h1>
                    <p className="text-sm text-muted-foreground">
                        {signUp ? "Upload and manage your videos." : "Welcome back."}
                    </p>
                </div>

                <form className="space-y-4" onSubmit={onSubmit}>
                    {signUp && (
                        <label className="block space-y-1.5">
                            <span className="text-sm font-medium">Name</span>
                            <Input
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                autoComplete="name"
                                maxLength={60}
                                required
                            />
                        </label>
                    )}
                    <label className="block space-y-1.5">
                        <span className="text-sm font-medium">Email</span>
                        <Input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="email"
                            required
                        />
                    </label>
                    <label className="block space-y-1.5">
                        <span className="text-sm font-medium">Password</span>
                        <Input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete={signUp ? "new-password" : "current-password"}
                            minLength={signUp ? 8 : undefined}
                            required
                        />
                        {signUp ? (
                            <span className="text-xs text-muted-foreground">At least 8 characters.</span>
                        ) : (
                            <Link
                                to="/forgot-password"
                                className="block text-right text-xs font-medium text-primary underline-offset-4 hover:underline"
                            >
                                Forgot password?
                            </Link>
                        )}
                    </label>

                    {!signUp && (
                        <label className="flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                            />
                            Keep me signed in
                            <span className="text-muted-foreground">(off: until you close the browser)</span>
                        </label>
                    )}

                    {(error ?? auth.error) && (
                        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                            {error ?? auth.error}
                        </p>
                    )}

                    <Button type="submit" className="w-full" disabled={busy}>
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        {signUp ? "Create account" : "Sign in"}
                    </Button>
                </form>

                <p className="mt-4 text-center text-sm text-muted-foreground">
                    {signUp ? "Already have an account?" : "New here?"}{" "}
                    <button
                        type="button"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                        onClick={() => {
                            setMode(signUp ? "signIn" : "signUp");
                            setError(null);
                        }}
                    >
                        {signUp ? "Sign in" : "Create an account"}
                    </button>
                </p>
            </div>
        </div>
    );
}
