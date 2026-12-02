"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type MainNavProps = {
  label: string;
  items: ReadonlyArray<{ href: string; label: string }>;
};

/** Navigace hlavičky storefrontu; skrytá pod `sm`, aktivní položka v barvě ink. */
export function MainNav({ label, items }: MainNavProps) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="hidden items-center gap-6 sm:flex">
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center text-sm font-semibold transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent",
              active ? "text-ink" : "text-muted",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
