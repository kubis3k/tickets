import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/logo";
import type { NavTarget } from "@/lib/admin/nav";
import { displayNameFromEmail } from "@/lib/admin/user-display";
import { signOut } from "@/lib/auth/actions";
import type { EffectiveRole } from "@/lib/auth/types";
import { cs } from "@/lib/i18n/cs";
import { BottomNav } from "./bottom-nav";
import { SideNav } from "./side-nav";
import { UserCard } from "./user-card";
import { UserMenu } from "./user-menu";

/**
 * Společná kostra adminu (org i platform). Serverová komponenta: data (uživatel, organizace,
 * role) načítá a ověřuje layout (guard je jeho první řádek), sem přicházejí jen jako props.
 */
export function AdminShell({
  email,
  role,
  nav,
  switcher,
  compactSwitcher,
  preview = false,
  children,
}: {
  email: string;
  /** Role z guardu layoutu (jen pro zobrazení). */
  role: EffectiveRole;
  nav: NavTarget;
  /** Pole „Aktivní firma" v levém panelu (desktop); platform admin ho nemá. */
  switcher?: ReactNode;
  /** Kompaktní přepínač v hlavičce na mobilu (nebo nadpis sekce u platform). */
  compactSwitcher?: ReactNode;
  /** Dev náhled: odhlášení se nevolá, tlačítko je neaktivní. */
  preview?: boolean;
  children: ReactNode;
}) {
  const home = nav.mode === "org" ? `/admin/${nav.slug}` : "/admin/platform";
  const name = displayNameFromEmail(email);
  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-5 overflow-y-auto border-r border-line bg-paper px-4 py-5 lg:flex">
        <Link
          href={home}
          className="w-fit rounded-control px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Logo size="sm" />
        </Link>
        <UserCard name={name} roleLabel={cs.admin.roles[role]} />
        {switcher ? <div className="pt-1">{switcher}</div> : null}
        <SideNav
          target={nav}
          label={nav.mode === "platform" ? cs.admin.platformNavLabel : undefined}
        />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-line bg-paper px-4 lg:justify-end lg:border-b-0 lg:bg-transparent lg:px-8">
          <div className="flex min-w-0 items-center gap-3 lg:hidden">
            <Link href={home} aria-label={cs.admin.title}>
              <Logo size="sm" />
            </Link>
            {compactSwitcher}
          </div>
          <UserMenu name={name} email={email} signOutAction={preview ? undefined : signOut} />
        </header>
        <div className="mx-auto w-full max-w-[1160px] flex-1 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-2">
          {children}
        </div>
      </div>
      <BottomNav target={nav} />
    </div>
  );
}
