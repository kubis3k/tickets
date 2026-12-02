"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { resolveNavEntries, type NavTarget } from "@/lib/admin/nav";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

export function SideNav({ target, label }: { target: NavTarget; label?: string }) {
  const pathname = usePathname();
  const entries = resolveNavEntries(target, pathname);
  return (
    <nav aria-label={label ?? cs.admin.mainNavLabel} className="flex flex-col gap-1">
      {entries.map((e) => {
        const Icon = e.icon;
        return (
          <Link
            key={e.key}
            href={e.href}
            aria-current={e.active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
              e.active
                ? "bg-accent-soft font-semibold text-accent"
                : "font-medium text-ink hover:bg-canvas",
            )}
          >
            <Icon
              className={cn("size-5 shrink-0", e.active ? "text-accent" : "text-muted")}
              aria-hidden="true"
            />
            {e.label}
          </Link>
        );
      })}
    </nav>
  );
}
