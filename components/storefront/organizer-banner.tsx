import Link from "next/link";
import { ArrowRight } from "lucide-react";

type OrganizerBannerProps = {
  eyebrow: string;
  title: string;
  cta: string;
  href: string;
};

/** Banner pro pořadatele: kontakt, žádná registrace. */
export function OrganizerBanner({ eyebrow, title, cta, href }: OrganizerBannerProps) {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-4 pb-16">
      <div className="relative overflow-hidden rounded-[32px] bg-linear-to-r from-hero-from via-hero-via to-hero-to p-8 text-paper md:p-14">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full border border-paper/15"
        />
        <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-bold tracking-[0.15em] text-paper/80 uppercase">{eyebrow}</p>
            <h2 className="mt-2 max-w-lg font-display text-[32px] md:text-5xl">{title}</h2>
          </div>
          <Link
            href={href}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-pill bg-paper px-6 text-sm font-bold text-ink transition-colors outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-hero-via"
          >
            {cta}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
