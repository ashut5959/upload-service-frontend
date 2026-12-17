import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
    "inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors [&>svg]:pointer-events-none",
    {
        variants: {
            variant: {
                default: "border-transparent bg-primary text-primary-foreground",
                secondary: "border-transparent bg-secondary text-secondary-foreground",
                destructive: "border-transparent bg-destructive/15 text-destructive dark:text-red-400",
                outline: "text-foreground",
                success: "border-transparent bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                warning: "border-transparent bg-amber-500/15 text-amber-600 dark:text-amber-400",
                info: "border-transparent bg-blue-500/15 text-blue-600 dark:text-blue-400",
            },
        },
        defaultVariants: {
            variant: "default",
        },
    }
)

function Badge({
    className,
    variant,
    ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
    return (
        <span
            data-slot="badge"
            className={cn(badgeVariants({ variant }), className)}
            {...props}
        />
    )
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants }
