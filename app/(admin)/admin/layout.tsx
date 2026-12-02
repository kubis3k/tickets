import type { ReactNode } from "react";
import { requireAuthenticated } from "@/lib/auth/guards";

/** Jen brána pro přihlášené; vzhled (menu, horní lišta, odhlášení) dodává AdminShell v podřízených layoutech. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAuthenticated();
  return <>{children}</>;
}
