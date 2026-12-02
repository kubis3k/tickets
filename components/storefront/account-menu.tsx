"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut, Ticket, User, UserRound } from "lucide-react";
import { signOutCustomerAction } from "@/app/(storefront)/ucet/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createSupabaseBrowserClient } from "@/lib/auth/supabase-browser";
import { headerAccount, type HeaderAccount } from "@/lib/customers/header";
import { CUSTOMER_LOGIN } from "@/lib/customers/paths";
import { cs } from "@/lib/i18n/cs";
import { CUSTOMER_HOME } from "@/lib/validation/customer-auth";

const t = cs.customer;

/**
 * Přihlásit / avatar účtu v hlavičce storefrontu. Stav čte ze session v prohlížeči (bez DB
 * a bez serverového požadavku), takže storefront zůstává statický. Jen zobrazení: přístup
 * k /ucet hlídá `requireCustomer`.
 */
export function AccountMenu() {
  const [account, setAccount] = useState<HeaderAccount | null>(null);

  useEffect(() => {
    let supabase: ReturnType<typeof createSupabaseBrowserClient>;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      return; // chybějící veřejné env: hlavička zůstane „Přihlásit"
    }
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setAccount(headerAccount(data.session?.user));
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccount(headerAccount(session?.user));
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  if (!account) {
    return (
      <Button
        asChild
        variant="secondary"
        size="sm"
        className="max-sm:size-11 max-sm:px-0 sm:has-[>svg]:px-4"
      >
        <Link href={CUSTOMER_LOGIN} aria-label={t.headerLogin}>
          <User aria-hidden="true" />
          <span className="max-sm:sr-only">{t.headerLogin}</span>
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t.menuLabel(account.name ?? account.email)}
        data-testid="account-menu"
        className="flex size-11 shrink-0 items-center justify-center rounded-pill outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-pill bg-accent-soft text-base font-semibold text-accent"
        >
          {account.initial}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        <DropdownMenuLabel className="space-y-0.5">
          {account.name ? (
            <span className="block truncate font-semibold text-ink">{account.name}</span>
          ) : null}
          <span className="block truncate text-sm font-normal text-muted">{account.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-line" />
        <DropdownMenuItem asChild className="min-h-11">
          <Link href={CUSTOMER_HOME}>
            <UserRound aria-hidden="true" />
            {t.menuProfile}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="min-h-11">
          <Link href={`${CUSTOMER_HOME}#vstupenky`}>
            <Ticket aria-hidden="true" />
            {t.menuTickets}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-line" />
        <form action={signOutCustomerAction}>
          <DropdownMenuItem asChild className="min-h-11">
            <button type="submit" className="w-full">
              <LogOut aria-hidden="true" />
              {t.signOut}
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
