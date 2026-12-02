import Image from "next/image";
import Link from "next/link";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

export type ActionEvent = {
  id: string;
  title: string;
  /** Předformátované datum, např. „so 12. 12.". */
  dateLabel: string;
  /** „Klub Přístav, Praha". */
  venue: string;
  href: string;
  imageSrc: string;
  imageAlt?: string;
  soldOut?: boolean;
};

function BentoCard({ event, big, className }: { event: ActionEvent; big?: boolean; className?: string }) {
  return (
    <Link
      href={event.href}
      data-slot="event-bento-card"
      className={cn(
        "group relative block overflow-hidden rounded-[20px] bg-night outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
        className,
      )}
    >
      <Image
        src={event.imageSrc}
        alt={event.imageAlt ?? ""}
        fill
        sizes={big ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"}
        className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
      />
      {/* Scrim: spodních 40 % je krytých min. 92 % night, text na něm má kontrast ≥ 4,5 : 1 (viz test design-tokens). */}
      <div aria-hidden="true" className="poster-scrim absolute inset-0" />
      <div className={cn("absolute inset-x-0 bottom-0 flex flex-col items-start", big ? "gap-2 p-6" : "gap-1 p-4")}>
        <h3 className={cn("font-display text-paper", big ? "text-[32px]" : "text-lg")}>{event.title}</h3>
        <p className={cn("text-paper/90", big ? "text-base" : "text-[13px]")}>
          {event.dateLabel} · {event.venue}
        </p>
        {big ? (
          <span className="mt-2 inline-flex min-h-11 items-center rounded-pill bg-accent px-6 text-sm font-bold text-paper shadow-glow">
            {cs.storefront.events.ticketsCta}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

/**
 * Bento mřížka akcí: vlevo velká karta (2 řádky), vpravo 2×2 menší. První akce je velká,
 * další čtyři malé. Pod `lg` karty pod sebou.
 */
export function EventBento({ events, className }: { events: ReadonlyArray<ActionEvent>; className?: string }) {
  const [first, ...rest] = events;
  if (!first) return null;
  return (
    <ul
      aria-label={cs.storefront.events.bentoLabel}
      data-slot="event-bento"
      className={cn("grid gap-4 sm:grid-cols-2 lg:h-[560px] lg:grid-cols-4 lg:grid-rows-2", className)}
    >
      <li className="sm:col-span-2 lg:row-span-2">
        <BentoCard event={first} big className="aspect-[4/5] sm:aspect-[16/10] lg:aspect-auto lg:h-full" />
      </li>
      {rest.slice(0, 4).map((e) => (
        <li key={e.id}>
          <BentoCard event={e} className="aspect-[16/11] lg:aspect-auto lg:h-full" />
        </li>
      ))}
    </ul>
  );
}
