"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive } from "@/lib/admin/nav";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

/** Podnavigace Nastavení: Organizace / Členové / Platby / Smlouvy. */
export function SettingsNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const base = `/admin/${slug}/settings`;
  const items = [
    { key: "organization", href: base, label: cs.admin.settingsNav.organization, exact: true },
    { key: "members", href: `${base}/members`, label: cs.admin.settingsNav.members, exact: false },
    { key: "payments", href: `${base}/payments`, label: cs.admin.settingsNav.payments, exact: false },
    { key: "contracts", href: `${base}/contracts`, label: cs.admin.settingsNav.contracts, exact: false },
  ];
  return (
    <nav aria-label={cs.admin.settingsNav.label} className="flex gap-2">
      {items.map((i) => {
        const active = isActive(pathname, i.href, { exact: i.exact });
        return (
          <Link
            key={i.key}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center rounded-control px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
              active ? "bg-accent-soft text-accent" : "text-ink hover:bg-paper",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
