import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { cs } from "@/lib/i18n/cs";

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const user = await requirePlatformAdmin();
  return (
    <AdminShell
      email={user.email}
      role="platform_admin"
      nav={{ mode: "platform" }}
      compactSwitcher={<span className="truncate text-sm font-semibold">{cs.platform.title}</span>}
    >
      {children}
    </AdminShell>
  );
}
