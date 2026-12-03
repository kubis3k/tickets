import { EventsList } from "@/components/events/events-list";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { eventBadgeStatus } from "@/lib/events/status";
import { listEvents } from "@/lib/events/service";
import { parseEventListTab } from "@/lib/events/tabs";
import { eventCoverUrl } from "@/lib/storage/cover-url";
import { formatPragueDateTime } from "@/lib/time/format";

export default async function EventsPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);
  const tab = parseEventListTab((await searchParams).tab);
  const now = new Date();
  const items = await listEvents(getDb(), org.id, tab, now);

  return (
    <EventsList
      slug={org.slug}
      tab={tab}
      rows={items.map((e) => ({
        id: e.id,
        name: e.name,
        status: eventBadgeStatus(e.status, e.startsAt, e.endsAt, now),
        dateLabel: formatPragueDateTime(e.startsAt),
        venueLabel: e.venueName ? [e.venueName, e.venueCity].filter(Boolean).join(", ") : null,
        coverUrl: eventCoverUrl(e.coverImage),
        sold: e.sold,
        capacity: e.capacity,
        href: `/admin/${org.slug}/events/${e.id}`,
      }))}
    />
  );
}
