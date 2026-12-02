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
        "flex flex-col gap-2 rounded-card border p-5",
        highlighted ? "border-ink bg-ink" : "border-line bg-paper",
        className
      )}
    >
      <span
        className={cn(
          "text-[11px] font-semibold tracking-wider uppercase",
          highlighted ? "text-paper" : "text-muted"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "font-display text-[44px] font-extrabold",
          highlighted ? "text-lime" : "text-ink"
        )}
      >
        {value}
      </span>
    </div>
  )
}
