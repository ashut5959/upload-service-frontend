import type { ReactNode } from "react";
import { UploadCloud } from "lucide-react";

// The centered card the sign-in pages share (login, forgot/reset password,
// email confirmation). They render outside the app shell.
export default function AuthCard({
    title,
    subtitle,
    children,
    footer,
}: {
    title: string;
    subtitle?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
}) {
    return (
        <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
            <div className="w-full max-w-sm rounded-xl border bg-background p-6 shadow-sm">
                <div className="mb-6 flex flex-col items-center gap-2 text-center">
                    <UploadCloud className="h-8 w-8 text-primary" />
                    <h1 className="text-xl font-semibold">{title}</h1>
                    {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
                </div>
                {children}
                {footer && <p className="mt-4 text-center text-sm text-muted-foreground">{footer}</p>}
            </div>
        </div>
    );
}

export function FormError({ children }: { children: ReactNode }) {
    return (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {children}
        </p>
    );
}

export function FormSuccess({ children }: { children: ReactNode }) {
    return (
        <p role="status" className="rounded-md bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
            {children}
        </p>
    );
}
