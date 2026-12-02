import type { ReactNode } from "react";
import { SettingsNav } from "@/components/admin/settings-nav";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";

/** Celé Nastavení je jen pro ownera (staff → 403); každá stránka pod tím má guard znovu. */
export default async function SettingsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner"]);
  return (
    <div className="space-y-6">
      <SettingsNav slug={org.slug} />
      {children}
    </div>
  );
}
