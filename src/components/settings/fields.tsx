import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

// Small form building blocks shared by the settings sections.

export function Section({
    id,
    title,
    description,
    owner,
    icon: Icon,
    children,
    footer,
}: {
    id: string;
    title: string;
    description: string;
    owner: string; // where it is saved: "This browser", "upload-service", …
    icon: ComponentType<{ className?: string }>;
    children: ReactNode;
    footer?: ReactNode;
}) {
    return (
        <section id={id} className="scroll-mt-6 rounded-xl border bg-card">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b p-4 sm:p-5">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-4" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="font-semibold leading-tight">{title}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
                    </div>
                </div>
                <Badge variant="outline">{owner}</Badge>
            </header>
            <div className="divide-y">{children}</div>
            {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t p-4">{footer}</footer>}
        </section>
    );
}

export function Row({
    label,
    hint,
    htmlFor,
    children,
}: {
    label: string;
    hint?: ReactNode;
    htmlFor?: string;
    children: ReactNode;
}) {
    return (
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5">
            <div className="min-w-0">
                <label htmlFor={htmlFor} className="text-sm font-medium">
                    {label}
                </label>
                {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
            </div>
            <div className="shrink-0 sm:max-w-[60%]">{children}</div>
        </div>
    );
}

export function Toggle({
    id,
    checked,
    onChange,
    disabled,
    label,
}: {
    id: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    label: string;
}) {
    return (
        <button
            id={id}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors outline-none",
                "focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
                checked ? "bg-primary" : "bg-input"
            )}
        >
            <span
                className={cn(
                    "pointer-events-none block size-5 rounded-full bg-background shadow-sm transition-transform",
                    checked ? "translate-x-5" : "translate-x-0"
                )}
            />
        </button>
    );
}

export function Select<T extends string>({
    id,
    value,
    options,
    onChange,
    disabled,
}: {
    id: string;
    value: T;
    options: Array<{ value: T; label: string }>;
    onChange: (value: T) => void;
    disabled?: boolean;
}) {
    return (
        <select
            id={id}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value as T)}
            className="h-9 w-full min-w-40 rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm dark:bg-input/30"
        >
            {options.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    );
}

export function Notice({ tone = "muted", children }: { tone?: "muted" | "error" | "warning"; children: ReactNode }) {
    return (
        <div
            className={cn(
                "m-4 rounded-lg px-3 py-2 text-sm sm:mx-5",
                tone === "error" && "bg-destructive/10 text-destructive",
                tone === "warning" && "bg-amber-500/10 text-amber-700 dark:text-amber-400",
                tone === "muted" && "bg-muted text-muted-foreground"
            )}
        >
            {children}
        </div>
    );
}
