"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { resolveNavEntries, type NavTarget } from "@/lib/admin/nav";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";
import { MoreSheet } from "./more-sheet";

const itemClass =
  "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent";

/** Mobilní spodní lišta (<lg): 4 primární položky + „Více". */
export function BottomNav({ target }: { target: NavTarget }) {
  const pathname = usePathname();
  const entries = resolveNavEntries(target, pathname);
  const primary = entries.filter((e) => e.mobilePrimary);
  const more = entries.filter((e) => !e.mobilePrimary);
  return (
    <nav
      aria-label={cs.admin.mobileNavLabel}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {primary.map((e) => {
        const Icon = e.icon;
        return (
          <Link
            key={e.key}
            href={e.href}
            aria-current={e.active ? "page" : undefined}
            className={cn(itemClass, e.active ? "bg-accent-soft text-accent" : "text-ink")}
          >
            <Icon className="size-6 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate text-[11px] font-semibold">{e.label}</span>
          </Link>
        );
      })}
      {more.length > 0 ? <MoreSheet entries={more} triggerClassName={itemClass} /> : null}
    </nav>
  );
}
