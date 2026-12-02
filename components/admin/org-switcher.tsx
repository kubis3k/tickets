"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cs } from "@/lib/i18n/cs";

export type SwitcherOrg = { slug: string; name: string };

/** Přepínač organizace. Seznam (jen organizace s rolí owner/staff) připravuje serverový layout. */
export function OrgSwitcher({
  current,
  orgs,
  showPlatformLink,
}: {
  current: SwitcherOrg;
  orgs: SwitcherOrg[];
  showPlatformLink: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={cs.admin.switcherLabel}
        className="flex min-h-11 min-w-0 max-w-64 items-center gap-2 rounded-pill border border-line-strong bg-paper px-4 text-sm font-semibold text-ink outline-none hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <span className="truncate">{current.name}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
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
