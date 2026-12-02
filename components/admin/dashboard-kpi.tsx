import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Odstín karty: jen pozadí (kpi-tint-1..4), nikdy text. */
export type KpiTint = 1 | 2 | 3 | 4;

const glow: Record<KpiTint, string> = {
  1: "[--glow:var(--kpi-tint-1)]",
  2: "[--glow:var(--kpi-tint-2)]",
  3: "[--glow:var(--kpi-tint-3)]",
  4: "[--glow:var(--kpi-tint-4)]",
};

/** KPI karta přehledu: štítek, ikona v tónovaném čtverci, velké číslo, vysvětlivka, místo na sparkline. */
export function DashboardKpi({
  label,
  value,
  hint,
  icon: Icon,
  tint,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tint: KpiTint;
}) {
  return (
    <div
      data-slot="dashboard-kpi"
      className={cn(
        "kpi-glow flex flex-col gap-3 rounded-[20px] bg-paper p-5 shadow-card",
        glow[tint],
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className="kpi-icon-tile grid size-9 shrink-0 place-items-center rounded-xl text-ink">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="font-display text-4xl text-ink">{value}</p>
      <p className="text-[13px] text-muted">{hint}</p>
      {/* Místo pro sparkline; data zatím nejsou. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 24"
        preserveAspectRatio="none"
        className="mt-1 h-6 w-full text-line-strong"
      >
        <line
          x1="0"
          y1="12"
          x2="120"
          y2="12"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="4 6"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
