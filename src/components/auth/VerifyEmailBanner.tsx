import { useState } from "react";
import { MailWarning } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AuthError, resendVerification, useAuth } from "@/auth/session";

// Shown inside the app until the signed-in user confirms their email.
export default function VerifyEmailBanner() {
    const auth = useAuth();
    const [busy, setBusy] = useState(false);
    if (auth.status !== "signedIn" || auth.user.emailVerified) return null;

    async function resend() {
        setBusy(true);
        try {
            const { sent } = await resendVerification();
            if (sent) toast.success(`Sent a new link to ${auth.user!.email}`);
            else toast.error("Too many emails in the last hour. Try again later.");
        } catch (err) {
            toast.error(err instanceof AuthError ? err.message : "Could not send the email");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-wrap items-center gap-3 border-b bg-amber-500/10 px-4 py-2 text-sm">
            <MailWarning className="size-4 shrink-0 text-amber-600" />
            <span className="flex-1">
                Please confirm your email: we sent a link to <strong>{auth.user.email}</strong>. You'll need it to reset your
                password.
            </span>
            <Button variant="outline" size="sm" disabled={busy} onClick={resend}>
                Resend link
            </Button>
        </div>
    );
}
