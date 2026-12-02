import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { OrgSwitcher } from "@/components/admin/org-switcher";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getAuthRepo } from "@/lib/auth/repo";

export default async function OrgAdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { user, org, role } = await requireOrgRoleBySlug(
    (await params).orgSlug,
    ["owner", "staff"],
  );
  // Přepínač: jen organizace, kde má uživatel správcovskou roli (door patří do skeneru).
  const memberships = (await getAuthRepo().listMemberships(user.id)).filter(
    (m) => m.role !== "door",
  );

  return (
    <AdminShell
      email={user.email}
      role={role}
      nav={{ mode: "org", slug: org.slug, role }}
      switcher={
        <OrgSwitcher
          variant="field"
          current={{ slug: org.slug, name: org.name }}
          orgs={memberships.map((m) => ({ slug: m.slug, name: m.name }))}
          showPlatformLink={role === "platform_admin"}
        />
      }
      compactSwitcher={
        <OrgSwitcher
          current={{ slug: org.slug, name: org.name }}
          orgs={memberships.map((m) => ({ slug: m.slug, name: m.name }))}
          showPlatformLink={role === "platform_admin"}
        />
      }
    >
      {children}
    </AdminShell>
  );
}
