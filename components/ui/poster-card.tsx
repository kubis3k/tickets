import Link from "next/link"
import { cn } from "@/lib/utils"

export type PosterEvent = {
  id: string
  title: string
  /** Předformátované datum, např. "Pá 14. 3. · 21:00". */
  dateLabel: string
  venue: string
  href: string
  imageUrl?: string | null
  imageAlt?: string
}

export function PosterCard({ event, className }: { event: PosterEvent; className?: string }) {
  return (
    <Link
      href={event.href}
      data-slot="poster-card"
      className={cn(
        "group flex flex-col gap-3 rounded-poster outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
        className
      )}
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-poster bg-canvas">
        {event.imageUrl ? (
          // Plakáty budou z externího úložiště; next/image se doplní s napojením (fáze 1).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.imageUrl}
            alt={event.imageAlt ?? ""}
            className="size-full object-cover"
            loading="lazy"
          />
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold tracking-wide text-accent uppercase">
          {event.dateLabel}
        </span>
        <span className="font-display text-3xl font-extrabold text-ink">{event.title}</span>
        <span className="text-base font-semibold text-ink">{event.venue}</span>
      </div>
    </Link>
  )
}
