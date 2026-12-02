import { PlaceholderPage } from "@/components/admin/placeholder-page";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";

export default async function OrgSectionPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);
  return <PlaceholderPage navKey="settlements" slug={org.slug} />;
}
