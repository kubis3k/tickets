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
import { fetchHeaderAccount, type HeaderAccount } from "@/lib/customers/header";
import { CUSTOMER_LOGIN } from "@/lib/customers/paths";
import { cs } from "@/lib/i18n/cs";
import { CUSTOMER_HOME } from "@/lib/validation/customer-auth";

const t = cs.customer;

type MenuState = { status: "loading" } | { status: "ready"; account: HeaderAccount | null };

/**
 * Přihlásit / avatar účtu v hlavičce storefrontu. Storefront zůstává statický: v prohlížeči
 * se jen zjistí, zda existuje session; teprve pak se dotáže `/ucet/stav` (no-store), zda je
 * to zákazník (člen týmu bez profilu zákazníka vidí „Přihlásit"). Jen zobrazení: přístup
 * k /ucet hlídá `requireCustomer`.
 */
export function AccountMenu() {
  const [state, setState] = useState<MenuState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    let seq = 0;
    const load = async (hasSession: boolean) => {
      const mine = ++seq;
      const account = hasSession ? await fetchHeaderAccount() : null; // bez session žádný požadavek
      if (active && mine === seq) setState({ status: "ready", account });
    };
    let supabase: ReturnType<typeof createSupabaseBrowserClient>;
    try {
      supabase = createSupabaseBrowserClient();
    } catch {
      void load(false); // chybějící veřejné env: „Přihlásit"
      return () => {
        active = false;
      };
    }
    void supabase.auth.getSession().then(({ data }) => load(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        if (session) setState({ status: "loading" });
        void load(Boolean(session));
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const account = state.status === "ready" ? state.account : null;

  if (!account) {
    const loading = state.status === "loading";
    return (
      <Button
        asChild
        variant="secondary"
        size="sm"
        className={`max-sm:size-11 max-sm:px-0 sm:has-[>svg]:px-4${loading ? " invisible" : ""}`}
      >
        <Link
          href={CUSTOMER_LOGIN}
          aria-label={t.headerLogin}
          aria-hidden={loading || undefined}
          tabIndex={loading ? -1 : undefined}
        >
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
