import { cn } from "@/lib/utils"

const INDICATOR_VARIANTS = {
    default: "bg-primary",
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    destructive: "bg-destructive",
} as const

function Progress({
    value,
    variant = "default",
    indeterminate = false,
    className,
}: {
    value: number
    variant?: keyof typeof INDICATOR_VARIANTS
    indeterminate?: boolean
    className?: string
}) {
    return (
        <div
            data-slot="progress"
            className={cn("relative h-2 w-full overflow-hidden rounded-full bg-muted", className)}
        >
            <div
                className={cn(
                    "h-full rounded-full ease-out",
                    INDICATOR_VARIANTS[variant],
                    indeterminate ? "animate-pulse" : "transition-[width] duration-300"
                )}
                style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
            />
        </div>
    )
}

export { Progress }
