import { OnboardingCard } from "@/components/admin/onboarding-card";
import { OverviewPlaceholder } from "@/components/admin/overview-placeholder";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { contractsValid, listAcceptances } from "@/lib/contracts/acceptances";
import { loadCurrentContracts } from "@/lib/contracts/documents";
import { getDb } from "@/lib/db/client";
import { countEvents } from "@/lib/events/count";
import { getOrganization } from "@/lib/orgs/organizations";
import { orgOnboarding } from "@/lib/orgs/onboarding";

export default async function OrgDashboardPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { org, role } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);

  // Checklist vede do Nastavení (jen vlastník); staff ho nevidí.
  let onboarding = null;
  if (role !== "staff") {
    const db = getDb();
    const [full, accepted, eventCount] = await Promise.all([
      getOrganization(db, org.id),
      listAcceptances(db, org.id),
      countEvents(db, org.id),
    ]);
    if (full) {
      const items = orgOnboarding({
        org: full,
        contractsAccepted: contractsValid(loadCurrentContracts(), accepted),
        eventCount,
      });
      if (!items.every((i) => i.done)) onboarding = <OnboardingCard items={items} />;
    }
  }

  return <OverviewPlaceholder orgName={org.name} onboarding={onboarding} />;
}
