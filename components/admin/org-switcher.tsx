"use client";

import { Check, ChevronDown, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

export type SwitcherOrg = { slug: string; name: string };

/** Přepínač organizace. Seznam (jen organizace s rolí owner/staff) připravuje serverový layout. */
export function OrgSwitcher({
  current,
  orgs,
  showPlatformLink,
  variant = "pill",
}: {
  current: SwitcherOrg;
  orgs: SwitcherOrg[];
  showPlatformLink: boolean;
  /** `field` = pole s plovoucím štítkem „Aktivní firma" (levý panel), `pill` = kompaktní (mobil). */
  variant?: "pill" | "field";
}) {
  const field = variant === "field";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={field ? `${cs.admin.activeOrg}: ${current.name}` : cs.admin.switcherLabel}
        className={cn(
          "flex min-w-0 items-center gap-2 border border-line-strong bg-paper text-ink outline-none hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
          field
            ? "relative min-h-12 w-full rounded-control px-3 text-[15px] font-semibold"
            : "min-h-11 max-w-64 rounded-pill px-4 text-sm font-semibold",
        )}
      >
        {field ? (
          <span
            aria-hidden="true"
            className="absolute -top-2 left-2.5 bg-paper px-1.5 text-xs font-medium text-muted"
          >
            {cs.admin.activeOrg}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-left">{current.name}</span>
        {field ? (
          <ChevronDown className="size-5 shrink-0 text-muted" aria-hidden="true" />
        ) : (
          <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {orgs.map((o) => (
          <DropdownMenuItem key={o.slug} asChild className="min-h-11">
            <Link
              href={`/admin/${o.slug}`}
              aria-current={o.slug === current.slug ? "true" : undefined}
            >
              <span className="flex-1 truncate">{o.name}</span>
              {o.slug === current.slug ? <Check aria-hidden="true" /> : null}
            </Link>
          </DropdownMenuItem>
        ))}
        {showPlatformLink ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="min-h-11">
              <Link href="/admin/platform">{cs.admin.platformLink}</Link>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
