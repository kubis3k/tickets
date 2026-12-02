import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { cs } from "@/lib/i18n/cs"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-pill px-3 py-1 text-xs font-semibold whitespace-nowrap",
  {
    variants: {
      variant: {
        draft: "bg-canvas text-muted",
        on_sale: "bg-success-bg text-success-fg",
        sold_out: "bg-ink text-paper",
        past: "bg-canvas text-muted-2",
        cancelled: "border border-danger bg-paper text-danger",
        accent: "bg-accent-soft text-accent",
        lime: "bg-lime text-ink",
      },
    },
    defaultVariants: { variant: "accent" },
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
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export type EventStatus = keyof typeof cs.ui.eventStatus

/** Stav akce vždy s textem (barva sama nestačí). */
function EventStatusBadge({
  status,
  className,
}: {
  status: EventStatus
  className?: string
}) {
  return (
    <Badge variant={status} className={className}>
      {cs.ui.eventStatus[status]}
    </Badge>
  )
}

export { Badge, EventStatusBadge, badgeVariants }
