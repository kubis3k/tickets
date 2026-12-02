import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type EmptyStateProps = {
  icon?: LucideIcon
  /** Jedna věta česky. */
  message: string
  /** Jeden další krok (odkaz nebo tlačítko). */
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, message, action, className }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center gap-4 rounded-card border border-dashed border-line-strong bg-paper px-6 py-12 text-center",
        className
      )}
    >
      {Icon ? (
        <span className="flex size-12 items-center justify-center rounded-pill bg-accent-soft text-accent">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      ) : null}
      <p className="max-w-sm text-base text-ink">{message}</p>
      {action ? <div>{action}</div> : null}
    </div>
  )
}
