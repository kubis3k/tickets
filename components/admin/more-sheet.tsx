"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { NavEntry } from "@/lib/admin/nav";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

/** Spodní panel „Více" na mobilu: položky, které se nevešly do spodní lišty. */
export function MoreSheet({
  entries,
  triggerClassName,
}: {
  entries: NavEntry[];
  triggerClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const anyActive = entries.some((e) => e.active);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={cn(triggerClassName, anyActive ? "bg-accent-soft text-accent" : "text-ink")}
        aria-current={anyActive ? "page" : undefined}
      >
        <Ellipsis className="size-6" aria-hidden="true" />
        <span className="text-[11px] font-semibold">{cs.admin.more}</span>
      </DialogTrigger>
      <DialogContent
        showCloseButton
        className="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 rounded-b-none pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-none"
      >
        <DialogTitle>{cs.admin.moreTitle}</DialogTitle>
        <DialogDescription className="sr-only">{cs.admin.moreTitle}</DialogDescription>
        <ul className="grid gap-1">
          {entries.map((e) => {
            const Icon = e.icon;
            return (
              <li key={e.key}>
                <Link
                  href={e.href}
                  onClick={() => setOpen(false)}
                  aria-current={e.active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    e.active ? "bg-accent-soft text-accent" : "text-ink hover:bg-canvas",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  {e.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
