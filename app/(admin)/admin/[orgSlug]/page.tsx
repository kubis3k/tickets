import { ChartColumn } from "lucide-react";
import { KpiCard } from "@/components/ui/kpi-card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { cs } from "@/lib/i18n/cs";

export default async function OrgDashboardPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);
  const t = cs.admin.dashboard;
  return (
    <main className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">{cs.orgAdmin.dashboardTitle(org.name)}</h1>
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
