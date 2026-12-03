import Image from "next/image";
import { CalendarDays, MapPin, Ticket } from "lucide-react";
import type { FeaturedEvent } from "@/lib/config/featured-events";
import { formatEventDate } from "@/lib/format/event-date";
import { cs } from "@/lib/i18n/cs";

const f = cs.storefront.home.featured;

const pillBase = "inline-flex min-h-12 items-center justify-center gap-2 rounded-pill px-6 text-sm font-bold";

/** Karta doporučené akce (plakát 4:5) + panel s detaily. Dočasné do fáze s daty akcí. */
export function FeaturedEventSection({ event, organizersHref }: { event: FeaturedEvent; organizersHref: string }) {
  const date = formatEventDate(event.startsAt);
  return (
    <div className="space-y-6">
      <article
        className="grid gap-6 md:grid-cols-[minmax(0,1fr)_2fr] md:items-stretch lg:gap-10"
        data-slot="featured-event"
      >
        <div className="relative aspect-[4/5] w-full max-w-[360px] overflow-hidden rounded-poster bg-canvas shadow-card max-md:mx-auto">
          <Image
            src={event.poster}
            alt={event.posterAlt}
            fill
            sizes="(min-width: 768px) 360px, 90vw"
            className="object-cover"
          />
        </div>
        <div className="flex flex-col justify-center gap-6 rounded-[20px] bg-paper p-6 shadow-card sm:p-8">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-accent">{date}</p>
            <h3 className="font-display text-3xl text-ink sm:text-[40px]">{event.title}</h3>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex gap-3">
              <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
              <div>
                <dt className="text-xs text-muted">{f.date}</dt>
                <dd className="text-base font-semibold text-ink">{date}</dd>
              </div>
            </div>
            <div className="flex gap-3">
              <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
              <div className="min-w-0">
                <dt className="text-xs text-muted">{f.venue}</dt>
                <dd className="text-base font-semibold text-ink">
                  {event.venue}, {event.city}
                </dd>
                <dd className="text-sm text-muted">{event.address}</dd>
              </div>
            </div>
            <div className="flex gap-3">
              <Ticket aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
              <div>
                <dt className="text-xs text-muted">{f.presale}</dt>
                <dd className="text-base font-semibold text-ink">
                  {event.ticketsUrl ? f.tickets : f.presaleSoonText}
                </dd>
              </div>
            </div>
          </dl>
          <div>
            {event.ticketsUrl ? (
              <a
                href={event.ticketsUrl}
                target="_blank"
                rel="noopener"
                className={`${pillBase} bg-accent text-paper outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 max-sm:w-full`}
              >
                {f.tickets}
              </a>
            ) : (
              <span
                data-testid="presale-soon"
                className={`${pillBase} border-[1.5px] border-line-strong bg-canvas text-ink max-sm:w-full`}
              >
                {f.presaleSoon}
              </span>
            )}
          </div>
        </div>
      </article>
      <p className="text-center text-sm text-muted">
        {f.organizerNote}{" "}
        <a href={organizersHref} className="font-semibold text-accent underline-offset-4 hover:underline">
          {cs.storefront.forOrganizers}
        </a>
      </p>
    </div>
  );
}
