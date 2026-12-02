import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { OrgSwitcher } from "@/components/admin/org-switcher";
import { OverviewPlaceholder } from "@/components/admin/overview-placeholder";
import { isDevToolsEnabled } from "@/lib/config/dev-tools";

export const metadata: Metadata = {
  title: "UI: admin",
  robots: { index: false, follow: false },
};

// Náhled skutečného AdminShell s mock daty (admin vyžaduje přihlášení a DB). Odhlášení je vypnuté.
export default function DevAdminPreviewPage() {
  if (!isDevToolsEnabled()) notFound();
  return (
    <AdminShell
      preview
      email="jana.novakova@example.com"
      role="owner"
      nav={{ mode: "org", slug: "demo", role: "owner" }}
      switcher={
        <OrgSwitcher
          variant="field"
          current={{ slug: "demo", name: "Demo Club" }}
          orgs={[
            { slug: "demo", name: "Demo Club" },
            { slug: "druhy", name: "Druhý Klub" },
          ]}
          showPlatformLink={false}
        />
      }
      compactSwitcher={
        <OrgSwitcher
          current={{ slug: "demo", name: "Demo Club" }}
          orgs={[
            { slug: "demo", name: "Demo Club" },
            { slug: "druhy", name: "Druhý Klub" },
          ]}
          showPlatformLink={false}
        />
      }
    >
      <OverviewPlaceholder orgName="Demo Club" />
    </AdminShell>
  );
}
