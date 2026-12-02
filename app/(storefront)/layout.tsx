import Link from "next/link";
import type { ReactNode } from "react";
import { Ticket } from "lucide-react";
import { MainNav } from "@/components/storefront/main-nav";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { brand } from "@/lib/config/brand";
import { operator } from "@/lib/config/operator";
import { cs } from "@/lib/i18n/cs";

const t = cs.storefront;

const footerLinks = [
  { href: "/obchodni-podminky", label: t.legal.terms },
  { href: "/ochrana-udaju", label: t.legal.privacy },
  { href: "/cookies", label: t.legal.cookies },
  { href: "/kontakt", label: t.legal.contact },
] as const;

const linkClass =
  "inline-flex min-h-11 items-center text-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent";

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  const organizersHref = operator.salesEmail ? `mailto:${operator.salesEmail}` : "/kontakt";
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-2">
          <Link href="/" className="inline-flex min-h-11 items-center" aria-label={brand.name}>
            <Logo />
          </Link>
          <MainNav label={t.mainNav} items={[{ href: "/", label: t.homeTitle }]} />
          <Button asChild variant="secondary" size="sm">
            <Link href="/moje-vstupenky">
              <Ticket aria-hidden="true" />
              {t.myTickets}
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-line bg-canvas">
        <nav
          aria-label={t.footerNav}
          className="mx-auto flex w-full max-w-5xl flex-wrap gap-x-6 px-4 py-4"
        >
          {footerLinks.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass}>
              {l.label}
            </Link>
          ))}
          <a href={organizersHref} className={linkClass}>
            {t.forOrganizers}
          </a>
        </nav>
        <p className="mx-auto w-full max-w-5xl px-4 pb-6 text-sm text-muted">
          © {new Date().getFullYear()} {brand.name}
        </p>
      </footer>
    </div>
  );
}
