import { cn } from "@/lib/utils"

type KpiCardProps = {
  label: string
  value: string
  /** Zvýrazněná karta (jen jedna na obrazovku). */
  highlighted?: boolean
  className?: string
}

export function KpiCard({ label, value, highlighted = false, className }: KpiCardProps) {
  return (
    <div
      data-slot="kpi-card"
      className={cn(
        "flex flex-col gap-2 rounded-card p-5 shadow-card",
        highlighted ? "bg-accent" : "bg-paper",
        className
      )}
    >
      <span
        className={cn(
          "text-[11px] font-semibold",
          highlighted ? "text-paper" : "text-muted"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "font-display text-[44px]",
          highlighted ? "text-paper" : "text-ink"
        )}
      >
        {value}
      </span>
    </div>
  )
}
