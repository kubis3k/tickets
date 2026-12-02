import { OverviewPlaceholder } from "@/components/admin/overview-placeholder";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";

export default async function OrgDashboardPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);
  return <OverviewPlaceholder orgName={org.name} />;
}
