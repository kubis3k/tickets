"use client";

import { LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cs } from "@/lib/i18n/cs";
import { Avatar } from "./avatar";

/** Avatar s menu: jméno, e-mail, Odhlásit. `signOutAction` je stávající server action `signOut`. */
export function UserMenu({
  name,
  email,
  signOutAction,
}: {
  name: string;
  email: string;
  /** Bez akce (dev náhled) je tlačítko neaktivní. */
  signOutAction?: () => Promise<void>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={cs.admin.userMenuLabel}
        className="grid size-11 shrink-0 place-items-center rounded-pill outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <Avatar name={name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold text-ink">{name}</span>
          <span className="truncate text-[13px] font-normal text-muted">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem asChild className="min-h-11">
            <button type="submit" className="w-full" disabled={!signOutAction}>
              <LogOut aria-hidden="true" />
              {cs.auth.signOut}
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
