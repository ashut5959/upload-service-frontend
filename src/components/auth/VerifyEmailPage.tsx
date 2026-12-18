import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { AuthError, useAuth, verifyEmail } from "@/auth/session";
import AuthCard, { FormError, FormSuccess } from "./AuthCard";

type Result = { ok: true } | { ok: false; message: string };

// Opened from the confirmation email. Confirms on load; the token works once,
// so StrictMode's double effect run must not send it twice.
export default function VerifyEmailPage() {
    const { token } = useSearch({ from: "/verify-email" });
    const auth = useAuth();
    const [result, setResult] = useState<Result | null>(null);
    const sent = useRef(false);

    useEffect(() => {
        if (!token || sent.current) return;
        sent.current = true;
        verifyEmail(token)
            .then(() => setResult({ ok: true }))
            .catch((err) =>
                setResult({ ok: false, message: err instanceof AuthError ? err.message : "Can't reach the sign-in service." })
            );
    }, [token]);

    const next =
        auth.status === "signedIn" ? (
            <Link to="/" className="font-medium text-primary underline-offset-4 hover:underline">
                Continue to the app
            </Link>
        ) : (
            <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
                Sign in
            </Link>
        );

    return (
        <AuthCard title="Confirm your email" footer={next}>
            {!token ? (
                <FormError>This link is incomplete. Open the link from the email again.</FormError>
            ) : !result ? (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Confirming…
                </div>
            ) : result.ok ? (
                <FormSuccess>Your email is confirmed. Thanks!</FormSuccess>
            ) : (
                <FormError>
                    {result.message} You can send a new link from the banner at the top of the app after signing in.
                </FormError>
            )}
        </AuthCard>
    );
}
