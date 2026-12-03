import { Hourglass } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DetailsTab } from "@/components/events/details-tab";
import { EventHeader } from "@/components/events/event-header";
import { eventToFormValues } from "@/components/events/fields";
import { ReviewTab } from "@/components/events/review-tab";
import { SettingsTab } from "@/components/events/settings-tab";
import { TicketsTab } from "@/components/events/tickets-tab";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { loadCurrentContracts } from "@/lib/contracts/documents";
import { listAcceptances } from "@/lib/contracts/acceptances";
import { getDb } from "@/lib/db/client";
import { CHECKLIST_ORDER, publishChecklist } from "@/lib/events/publish";
import { getEvent } from "@/lib/events/service";
import { eventBadgeStatus } from "@/lib/events/status";
import { EVENT_DETAIL_TABS, parseEventTab, type EventDetailTab } from "@/lib/events/tabs";
import { listVenues } from "@/lib/events/venues";
import { cs } from "@/lib/i18n/cs";
import { listTicketTypes } from "@/lib/inventory/capacity";
import { getOrganization } from "@/lib/orgs/organizations";
import { listWavesForEvent } from "@/lib/pricing/waves";
import { listPromos } from "@/lib/promo/service";
import { eventCoverUrl } from "@/lib/storage/cover-url";
import { formatPragueDateTime } from "@/lib/time/format";
import {
  setEventFeeOverrideAction,
  updateEventAction,
  upsertVenueAction,
} from "../actions";
import {
  createPromoAction,
  createTicketTypeAction,
  createWaveAction,
  deletePromoAction,
  deleteTicketTypeAction,
  deleteWaveAction,
  endPromoAction,
  publishEventAction,
  reorderWavesAction,
  unpublishEventAction,
  updatePromoAction,
  updateTicketTypeAction,
  updateWaveAction,
  uploadEventCoverAction,
} from "./actions";

export default async function EventDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; eventId: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { org: ref, role } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);
  const id = z.uuid().safeParse((await params).eventId);
  if (!id.success) notFound();
  const db = getDb();
  const event = await getEvent(db, ref.id, id.data);
  if (!event) notFound();

  const slug = ref.slug;
  const tab = parseEventTab((await searchParams).tab);
  const now = new Date();
  const venues = await listVenues(db, ref.id);
  const venue = venues.find((v) => v.id === event.venueId);
  const summary = [formatPragueDateTime(event.startsAt), venue ? venue.name : cs.eventUi.noVenue].join(" · ");
  const values = eventToFormValues(event);
  const update = updateEventAction.bind(null, slug, event.id);

  const renderTab = async (current: EventDetailTab) => {
    switch (current) {
      case "details":
        return (
          <DetailsTab
            values={values}
            venues={venues}
            coverUrl={eventCoverUrl(event.coverImage)}
            actions={{
              update,
              uploadCover: uploadEventCoverAction.bind(null, slug, event.id),
              createVenue: upsertVenueAction.bind(null, slug, null),
            }}
          />
        );
      case "tickets": {
        const [types, waves, promos] = await Promise.all([
          listTicketTypes(db, ref.id, event.id),
          listWavesForEvent(db, ref.id, event.id),
          listPromos(db, ref.id, event.id),
        ]);
        return (
          <TicketsTab
            eventCapacity={event.totalCapacity}
            types={types}
            waves={waves}
            promos={promos}
            now={now}
            actions={{
              createType: createTicketTypeAction.bind(null, slug, event.id),
              updateType: (typeId) => updateTicketTypeAction.bind(null, slug, typeId),
              deleteType: (typeId) => deleteTicketTypeAction.bind(null, slug, typeId),
              createWave: (typeId) => createWaveAction.bind(null, slug, typeId),
              updateWave: (waveId) => updateWaveAction.bind(null, slug, waveId),
              deleteWave: (waveId) => deleteWaveAction.bind(null, slug, waveId),
              reorderWaves: (ticketTypeId, waveIds) => reorderWavesAction.bind(null, slug, { ticketTypeId, waveIds }),
              createPromo: createPromoAction.bind(null, slug, event.id),
              updatePromo: (promoId) => updatePromoAction.bind(null, slug, promoId),
              deletePromo: (promoId) => deletePromoAction.bind(null, slug, promoId),
              endPromo: (promoId) => endPromoAction.bind(null, slug, promoId),
            }}
          />
        );
      }
      case "settings":
        return (
          <SettingsTab
            values={values}
            venues={venues}
            feeOverrideBps={event.feeOverrideBps}
            actions={{
              update,
              // jen platform admin; owner a staff kartu provize nevidí (akce má vlastní guard)
              setFeeOverride:
                role === "platform_admin" ? setEventFeeOverrideAction.bind(null, slug, event.id) : undefined,
            }}
          />
        );
      case "review": {
        const org = await getOrganization(db, ref.id);
        if (!org) notFound();
        const [types, waves, accepted] = await Promise.all([
          listTicketTypes(db, ref.id, event.id),
          listWavesForEvent(db, ref.id, event.id),
          listAcceptances(db, ref.id),
        ]);
        const missing = publishChecklist(event, org, types, waves, { current: loadCurrentContracts(), accepted }, now);
        return (
          <ReviewTab
            order={CHECKLIST_ORDER}
            status={event.status}
            missing={missing}
            canOpenSettings={role !== "staff"}
            publicPath={`/${org.slug}/${event.slug}`}
            actions={{
              publish: publishEventAction.bind(null, slug, event.id),
              unpublish: unpublishEventAction.bind(null, slug, event.id),
            }}
          />
        );
      }
      default: {
        const phase = EVENT_DETAIL_TABS.find((t) => t.key === current)?.phase ?? 0;
        return <EmptyState icon={Hourglass} message={cs.eventUi.comingInPhase(phase)} />;
      }
    }
  };
  const body = await renderTab(tab);

  return (
    <main className="space-y-6">
      <EventHeader
        slug={slug}
        name={event.name}
        status={eventBadgeStatus(event.status, event.startsAt, event.endsAt, now)}
        summary={summary}
        tab={tab}
        tabHref={(key) => `/admin/${slug}/events/${event.id}?tab=${key}`}
      />
      {body}
    </main>
  );
}
