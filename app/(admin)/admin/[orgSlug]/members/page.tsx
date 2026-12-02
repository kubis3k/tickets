import { redirect } from "next/navigation";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";

/** Zpětná kompatibilita: Členové se přesunuli pod Nastavení. */
export default async function LegacyMembersRedirect({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner"]);
  redirect(`/admin/${org.slug}/settings/members`);
}
