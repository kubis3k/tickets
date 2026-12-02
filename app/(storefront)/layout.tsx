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

const columns = (organizersHref: string) =>
  [
    {
      title: t.footerTickets,
      links: [
        { href: "/#akce", label: t.navEvents },
        { href: "/moje-vstupenky", label: t.myTickets },
      ],
    },
    {
      title: t.footerOrganizer,
      links: [
        { href: organizersHref, label: t.forOrganizers },
        { href: "/login", label: t.login },
      ],
    },
    {
      title: t.footerLegal,
      links: [
        { href: "/obchodni-podminky", label: t.legal.terms },
        { href: "/ochrana-udaju", label: t.legal.privacy },
        { href: "/cookies", label: t.legal.cookies },
        { href: "/kontakt", label: t.legal.contact },
      ],
    },
  ] as const;

const linkClass =
  "inline-flex min-h-11 items-center text-sm font-medium text-paper underline-offset-4 hover:text-accent-night hover:underline focus-visible:outline-2 focus-visible:outline-accent-night";

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  const organizersHref = operator.salesEmail ? `mailto:${operator.salesEmail}` : "/kontakt";
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="inline-flex min-h-11 items-center" aria-label={brand.name}>
            <Logo />
          </Link>
          <MainNav
            label={t.mainNav}
            items={[
              { href: "/", label: t.navHome },
              { href: "/#akce", label: t.navEvents },
            ]}
          />
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="max-sm:size-11 max-sm:px-0 sm:has-[>svg]:px-4"
            >
              <Link href="/moje-vstupenky">
                <Ticket aria-hidden="true" />
                <span className="max-sm:sr-only">{t.myTickets}</span>
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/#akce">{t.findEvent}</Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="bg-night text-paper">
        <div className="mx-auto grid w-full max-w-[1120px] gap-10 px-4 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div className="max-w-xs">
            <Link href="/" className="inline-flex min-h-11 items-center" aria-label={brand.name}>
              <Logo onDark />
            </Link>
            <p className="mt-3 text-sm text-night-muted">{t.footerBlurb}</p>
          </div>
          <nav aria-label={t.footerNav} className="contents">
          {columns(organizersHref).map((col) => (
            <div key={col.title}>
              <p className="text-xs font-bold tracking-[0.15em] text-night-muted uppercase">
                {col.title}
              </p>
              <ul className="mt-2">
                {col.links.map((l) => (
                  <li key={l.href + l.label}>
                    <Link href={l.href} className={linkClass}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          </nav>
        </div>
        <div className="mx-auto w-full max-w-[1120px] px-4 pb-8">
          <p className="border-t border-paper/10 pt-6 text-center text-[13px] text-night-muted">
            © {new Date().getFullYear()} {brand.name}
          </p>
        </div>
      </footer>
    </div>
  );
}
