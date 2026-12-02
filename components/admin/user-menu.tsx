"use client";

import { CircleUser, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cs } from "@/lib/i18n/cs";

/** E-mail uživatele + Odhlásit. `signOutAction` je stávající server action `signOut`. */
export function UserMenu({
  email,
  signOutAction,
}: {
  email: string;
  /** Bez akce (dev náhled) je tlačítko neaktivní. */
  signOutAction?: () => Promise<void>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={cs.admin.userMenuLabel}
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-pill px-2 text-sm text-ink outline-none hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:max-w-56 sm:justify-start sm:px-3"
      >
        {/* Na mobilu jen ikona, e-mail by se překrýval s přepínačem organizace. */}
        <CircleUser className="size-6 sm:hidden" aria-hidden="true" />
        <span className="hidden truncate sm:inline">{email}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="truncate text-muted">{email}</DropdownMenuLabel>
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
