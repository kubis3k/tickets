import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/logo";
import type { NavTarget } from "@/lib/admin/nav";
import { signOut } from "@/lib/auth/actions";
import { cs } from "@/lib/i18n/cs";
import { BottomNav } from "./bottom-nav";
import { SideNav } from "./side-nav";
import { UserMenu } from "./user-menu";

/**
 * Společná kostra adminu (org i platform). Serverová komponenta: data (uživatel, organizace,
 * role) načítá a ověřuje layout (guard je jeho první řádek), sem přicházejí jen jako props.
 */
export function AdminShell({
  email,
  nav,
  switcher,
  preview = false,
  children,
}: {
  email: string;
  nav: NavTarget;
  /** Přepínač organizace (org admin) nebo nadpis sekce (platform). */
  switcher: ReactNode;
  /** Dev náhled: odhlášení se nevolá, tlačítko je neaktivní. */
  preview?: boolean;
  children: ReactNode;
}) {
  const home = nav.mode === "org" ? `/admin/${nav.slug}` : "/admin/platform";
  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 overflow-y-auto border-r border-line bg-paper p-4 lg:flex">
        <Link
          href={home}
          className="rounded-control px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Logo size="sm" />
        </Link>
        <SideNav
          target={nav}
          label={nav.mode === "platform" ? cs.admin.platformNavLabel : undefined}
        />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-paper px-4 py-2 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href={home} className="lg:hidden" aria-label={cs.admin.title}>
              <Logo size="sm" />
            </Link>
            {switcher}
          </div>
          <UserMenu email={email} signOutAction={preview ? undefined : signOut} />
        </header>
        <div className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 lg:p-6 lg:pb-6">{children}</div>
      </div>
      <BottomNav target={nav} />
    </div>
  );
}
