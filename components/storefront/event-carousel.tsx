"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { cs } from "@/lib/i18n/cs";
import type { ActionEvent } from "./event-bento";

const arrowClass =
  "grid size-11 place-items-center rounded-pill border border-line-strong bg-paper text-ink outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2";

/** Sekce s horizontálním scroll-snap řádkem plakátů 4:5, nadpisem, odkazem „Zobrazit vše" a šipkami. */
export function EventCarousel({
  title,
  subtitle,
  showAllHref,
  events,
}: {
  title: string;
  subtitle?: string;
  showAllHref: string;
  events: ReadonlyArray<ActionEvent>;
}) {
  const rail = useRef<HTMLUListElement>(null);

  function scrollBy(dir: 1 | -1) {
    const el = rail.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <section aria-label={title} data-slot="event-carousel" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl sm:text-[32px]">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-4">
          <Link
            href={showAllHref}
            className="rounded-sm text-sm font-semibold text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            {cs.storefront.events.showAll} <span aria-hidden="true">›</span>
          </Link>
          <div className="hidden items-center gap-2 sm:flex">
            <button type="button" aria-label={cs.storefront.events.prev} onClick={() => scrollBy(-1)} className={arrowClass}>
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button type="button" aria-label={cs.storefront.events.next} onClick={() => scrollBy(1)} className={arrowClass}>
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <ul
        ref={rail}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 [scrollbar-width:none] motion-reduce:scroll-auto sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {events.map((e) => (
          <li key={e.id} className="w-[200px] shrink-0 snap-start sm:w-[240px]">
            <Link
              href={e.href}
              className="group flex flex-col gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-canvas">
                <Image
                  src={e.imageSrc}
                  alt={e.imageAlt ?? ""}
                  fill
                  sizes="240px"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
                {e.soldOut ? (
                  <span className="absolute left-3 top-3 rounded-pill bg-danger px-3 py-1 text-xs font-semibold text-paper">
                    {cs.storefront.events.soldOut}
                  </span>
                ) : null}
              </div>
              <div className="space-y-0.5">
                <h3 className="text-base font-semibold leading-snug text-ink">{e.title}</h3>
                <p className="text-[13px] text-muted">
                  {e.dateLabel} · {e.venue}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
