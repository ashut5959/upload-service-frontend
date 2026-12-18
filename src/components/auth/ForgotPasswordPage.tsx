import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthError, requestPasswordReset } from "@/auth/session";
import AuthCard, { FormError, FormSuccess } from "./AuthCard";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await requestPasswordReset(email);
            setSent(true);
        } catch (err) {
            setError(err instanceof AuthError ? err.message : "Can't reach the sign-in service. Try again.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <AuthCard
            title="Forgot your password?"
            subtitle="Enter your account's email and we'll send you a link to choose a new one."
            footer={
                <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
                    Back to sign in
                </Link>
            }
        >
            {sent ? (
                <FormSuccess>
                    If <strong>{email}</strong> has an account, a reset link is on its way. It works once and expires in 30 minutes.
                    Check your spam folder if it doesn't arrive.
                </FormSuccess>
            ) : (
                <form className="space-y-4" onSubmit={onSubmit}>
                    <label className="block space-y-1.5">
                        <span className="text-sm font-medium">Email</span>
                        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
                    </label>
                    {error && <FormError>{error}</FormError>}
                    <Button type="submit" className="w-full" disabled={busy}>
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                        Send reset link
                    </Button>
                </form>
            )}
        </AuthCard>
    );
}
