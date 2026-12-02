import { PosterCard, type PosterEvent } from "@/components/ui/poster-card"
import { cn } from "@/lib/utils"

export function EventGrid({
  events,
  className,
}: {
  events: ReadonlyArray<PosterEvent>
  className?: string
}) {
  return (
    <ul
      data-slot="event-grid"
      className={cn(
        "grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-4",
        className
      )}
    >
      {events.map((event) => (
        <li key={event.id}>
          <PosterCard event={event} />
        </li>
      ))}
    </ul>
  )
}
