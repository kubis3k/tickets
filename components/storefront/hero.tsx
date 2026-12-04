import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles, Ticket } from "lucide-react";
import { brand } from "@/lib/config/brand";
import { cn } from "@/lib/utils";

type HeroLink = { label: string; href: string };

type HeroProps = {
  eyebrow: string;
  title: string;
  text: string;
  primary: HeroLink;
  secondary: HeroLink;
  posterHint: string;
  posterTitle: string;
  /** Doporučená akce: místo karty s písmenem značky se ukáže její plakát. */
  featured?: { poster: string; posterAlt: string; dateLabel: string; title: string } | null;
};

const pill =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-pill px-6 text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-hero-via max-sm:w-full";

/** Úvodní hero na celou šířku: gradient hero-*, dvě kolony (plakát + text). */
export function Hero({ eyebrow, title, text, primary, secondary, posterHint, posterTitle, featured }: HeroProps) {
  const letter = brand.name.charAt(0).toUpperCase();
  return (
    <section className="relative overflow-hidden bg-linear-to-r from-hero-from via-hero-via to-hero-to pt-12 pb-24 text-paper sm:pt-16 sm:pb-28">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-32 size-[420px] rounded-full border border-paper/15"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -bottom-48 size-[560px] rounded-full border border-paper/15"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-10 right-1/3 size-72 rounded-full border border-paper/15"
      />
      <div className="relative mx-auto grid w-full max-w-[1120px] items-center gap-12 px-4 md:grid-cols-2 md:gap-16">
        {featured ? (
          <div className="relative hidden justify-self-center md:block">
            <div className="relative aspect-[4/5] w-[320px] overflow-hidden rounded-[28px] bg-night shadow-card-lg lg:w-[360px]">
              <Image
                src={featured.poster}
                alt={featured.posterAlt}
                fill
                priority
                sizes="360px"
                className="object-cover"
              />
            </div>
            <div className="absolute -top-5 -right-5 flex rotate-3 items-center gap-3 rounded-2xl bg-paper px-4 py-3 text-ink shadow-card-lg">
              <Ticket aria-hidden="true" className="size-6 text-accent" />
              <div className="leading-tight">
                <p className="text-xs text-muted">{featured.dateLabel}</p>
                <p className="text-sm font-bold">{featured.title}</p>
              </div>
            </div>
          </div>
        ) : (
          <div aria-hidden="true" className="relative hidden md:block">
            <div className="relative flex aspect-[5/4] items-center justify-center rounded-[28px] bg-linear-to-br from-poster-from to-night shadow-card-lg">
              <span className="font-display text-[140px] leading-none text-paper/35">{letter}</span>
            </div>
            <div className="absolute -top-5 -right-5 flex rotate-3 items-center gap-3 rounded-2xl bg-paper px-4 py-3 text-ink shadow-card-lg">
              <Ticket className="size-6 text-accent" />
              <div className="leading-tight">
                <p className="text-xs text-muted">{posterHint}</p>
                <p className="text-sm font-bold">{posterTitle}</p>
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-col items-start gap-6 max-sm:items-stretch">
          <p className="inline-flex items-center gap-2 self-start rounded-pill border border-paper/30 bg-night/25 px-4 py-1.5 text-xs font-bold tracking-[0.15em] text-paper uppercase">
            <Sparkles aria-hidden="true" className="size-4" />
            {eyebrow}
          </p>
          <h1 className="font-display text-[40px] sm:text-6xl lg:text-7xl">{title}</h1>
          <p className="max-w-md text-lg text-paper">{text}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href={primary.href} className={cn(pill, "bg-paper text-ink hover:bg-canvas")}>
              {primary.label}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link
              href={secondary.href}
              className={cn(pill, "border-[1.5px] border-paper text-paper hover:bg-paper/10")}
            >
              {secondary.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
