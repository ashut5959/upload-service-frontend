import { useState, type FormEvent } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthError, resetPassword } from "@/auth/session";
import AuthCard, { FormError, FormSuccess } from "./AuthCard";

export default function ResetPasswordPage() {
    const { token } = useSearch({ from: "/reset-password" });
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        if (password !== confirm) {
            setError("The two passwords don't match.");
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await resetPassword(token ?? "", password);
            setDone(true);
        } catch (err) {
            setError(err instanceof AuthError ? err.message : "Can't reach the sign-in service. Try again.");
        } finally {
            setBusy(false);
        }
    }

    const backToLogin = (
        <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            Sign in
        </Link>
    );

    if (!token) {
        return (
            <AuthCard title="Reset password" footer={backToLogin}>
                <FormError>
                    This link is incomplete. Open the link from the email again, or{" "}
                    <Link to="/forgot-password" className="underline">
                        ask for a new one
                    </Link>
                    .
                </FormError>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Choose a new password" subtitle="You'll be signed out on every device." footer={backToLogin}>
            {done ? (
                <FormSuccess>Your password is changed. Sign in with the new one.</FormSuccess>
            ) : (
                <form className="space-y-4" onSubmit={onSubmit}>
                    <label className="block space-y-1.5">
                        <span className="text-sm font-medium">New password</span>
                        <Input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                            minLength={8}
                            required
                            autoFocus
                        />
                        <span className="text-xs text-muted-foreground">At least 8 characters.</span>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="text-sm font-medium">Repeat it</span>
                        <Input
                            type="password"
                            value={confirm}
                            onChange={(e) => setConfirm(e.target.value)}
                            autoComplete="new-password"
                            minLength={8}
                            required
                        />
                    </label>
                    {error && (
                        <FormError>
                            {error}{" "}
                            {/expired|invalid/i.test(error) && (
                                <Link to="/forgot-password" className="underline">
                                    Ask for a new link
                                </Link>
                            )}
                        </FormError>
                    )}
                    <Button type="submit" className="w-full" disabled={busy}>
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        Change password
                    </Button>
                </form>
            )}
        </AuthCard>
    );
}
