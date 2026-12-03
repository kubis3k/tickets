import { ChartColumn, Percent, ShoppingBag, Ticket, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cs } from "@/lib/i18n/cs";
import { DashboardKpi } from "./dashboard-kpi";
import { PageHeader } from "./page-header";
import { RefreshButton } from "./refresh-button";

const timeFormat = new Intl.DateTimeFormat("cs-CZ", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Prague",
});

function LiveDot() {
  return <span aria-hidden="true" className="size-2 shrink-0 rounded-pill bg-success" />;
}

const cardClass = "rounded-[20px] bg-paper p-5 shadow-card sm:p-6";
const cardTitle = "text-xs font-semibold uppercase tracking-[0.12em] text-muted";

/** Obsah stránky Přehled (zatím bez dat); sdílí ho stránka adminu i dev náhled. */
export function OverviewPlaceholder({ orgName, onboarding }: { orgName: string; onboarding?: ReactNode }) {
  const t = cs.admin.dashboard;
  const dash = t.valuePlaceholder;
  const periods = (["today", "week", "month", "year", "all"] as const).map((k) => ({
    value: k,
    label: t.periods[k],
  }));
  const metrics = (["revenue", "orders", "tickets"] as const).map((k) => ({
    value: k,
    label: t.chart[k],
  }));
  return (
    <main className="space-y-6">
      <PageHeader
        title={cs.admin.nav.overview}
        subtitle={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold text-ink">{orgName}</span>
            <span className="flex items-center gap-2 text-muted">
              <LiveDot />
              {t.live} · {t.updatedAt(timeFormat.format(new Date()))}
            </span>
          </div>
        }
        actions={
          <>
            <SegmentedControl options={periods} defaultValue="month" label={t.periodLabel} className="min-w-0 flex-1 justify-between sm:flex-none" />
            <RefreshButton />
          </>
        }
      />

      {onboarding}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardKpi label={t.kpi.revenue.label} value={dash} hint={t.kpi.revenue.hint} icon={Wallet} tint={1} />
        <DashboardKpi label={t.kpi.tickets.label} value={dash} hint={t.kpi.tickets.hint} icon={Ticket} tint={2} />
        <DashboardKpi label={t.kpi.orders.label} value={dash} hint={t.kpi.orders.hint} icon={ShoppingBag} tint={3} />
        <DashboardKpi label={t.kpi.conversion.label} value={dash} hint={t.kpi.conversion.hint} icon={Percent} tint={4} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${cardClass} lg:col-span-2`} aria-labelledby="chart-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 id="chart-title" className={cardTitle}>
                {t.chart.title}
              </h2>
              <p className="text-sm text-muted">{t.chart.subtitle}</p>
            </div>
            <SegmentedControl options={metrics} label={t.chart.metricLabel} size="sm" />
          </div>
          <div className="mt-6 flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line-strong px-6 text-center">
            <span className="grid size-12 place-items-center rounded-pill bg-accent-soft text-accent">
              <ChartColumn className="size-6" aria-hidden="true" />
            </span>
            <p className="max-w-xs text-base text-ink">{t.chart.empty}</p>
          </div>
        </section>

        <section className={cardClass} aria-labelledby="live-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="live-title" className={cardTitle}>
              {t.liveOrders.title}
            </h2>
            <span className="flex items-center gap-2 text-[13px] font-medium text-success-fg">
              <LiveDot />
              {t.live}
            </span>
          </div>
          <div className="mt-6 flex min-h-64 items-center justify-center rounded-2xl bg-canvas px-6 text-center">
            <p className="text-base text-muted">{t.liveOrders.empty}</p>
          </div>
        </section>
      </div>
    </main>
  );
}
