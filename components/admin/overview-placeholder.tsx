import { ChartColumn } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { cs } from "@/lib/i18n/cs";

/** Obsah stránky Přehled; sdílí ho stránka adminu i dev náhled. */
export function OverviewPlaceholder({ orgName }: { orgName: string }) {
  const t = cs.admin.dashboard;
  return (
    <main className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">{cs.orgAdmin.dashboardTitle(orgName)}</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={t.soldToday} value={t.valuePlaceholder} />
        <KpiCard label={t.revenueToday} value={t.valuePlaceholder} />
        <KpiCard label={t.revenue7d} value={t.valuePlaceholder} />
        <KpiCard label={t.nextEvent} value={t.valuePlaceholder} />
      </div>
      <EmptyState icon={ChartColumn} message={t.emptyMessage} />
    </main>
  );
}
