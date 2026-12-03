"use client";

import { OnboardingCard } from "@/components/admin/onboarding-card";
import { OverviewPlaceholder } from "@/components/admin/overview-placeholder";
import { DetailsTab } from "@/components/events/details-tab";
import { EventHeader } from "@/components/events/event-header";
import { eventToFormValues } from "@/components/events/fields";
import { EventsList, type EventListRow } from "@/components/events/events-list";
import { ReviewTab } from "@/components/events/review-tab";
import { SettingsTab } from "@/components/events/settings-tab";
import { TicketsTab, type TicketsTabActions } from "@/components/events/tickets-tab";
import type { SpecFormAction } from "@/components/forms/spec-form";
import { StripeCard } from "@/components/payments/stripe-card";
import type { ChecklistItem, ChecklistKey } from "@/lib/events/publish";
import type { EventRow } from "@/lib/events/service";
import type { EventDetailTab, EventListTab } from "@/lib/events/tabs";
import type { Venue } from "@/lib/events/venues";
import type { TicketTypeWithInventory } from "@/lib/inventory/capacity";
import type { MutationResult } from "@/lib/orgs/state";
import { orgOnboarding } from "@/lib/orgs/onboarding";
import type { AccountUiState } from "@/lib/payments/connect";
import type { PriceWaveRow } from "@/lib/pricing/waves";
import type { PromoCodeRow } from "@/lib/promo/service";
import { cs } from "@/lib/i18n/cs";

// Náhled obrazovek F1 s fake daty (bez DB a bez server actions). Akce jen vrací potvrzení.

export type PreviewView = "list" | "overview" | "details" | "tickets" | "settings" | "review" | "review-ready" | "stripe";

const SLUG = "demo";
const ORG_ID = "00000000-0000-4000-8000-000000000001";
const EVENT_ID = "00000000-0000-4000-8000-0000000000e1";
const VENUE_ID = "00000000-0000-4000-8000-0000000000a1";
const TYPE_EARLY = "00000000-0000-4000-8000-0000000000b1";
const TYPE_VIP = "00000000-0000-4000-8000-0000000000b2";
const CREATED = new Date("2026-12-01T10:00:00Z");

const saved: SpecFormAction = async () => ({ ok: true, message: "Uloženo." });
const done = async (): Promise<MutationResult> => ({ ok: true, message: "Hotovo." });
const doneFor = () => done;

const venues: Venue[] = [
  { id: VENUE_ID, organizationId: ORG_ID, name: "Klub Přístav", address: "Nábřeží 12", city: "Praha", capacity: 900, createdAt: CREATED },
];

const event: EventRow = {
  id: EVENT_ID,
  organizationId: ORG_ID,
  venueId: VENUE_ID,
  slug: "nocni-vlna",
  name: "Noční vlna",
  description: "Klubová noc s hosty z celé Evropy.\nDveře otevíráme ve 21:00.",
  coverImage: null,
  startsAt: new Date("2027-03-12T20:00:00Z"),
  endsAt: new Date("2027-03-13T03:00:00Z"),
  doorsAt: new Date("2027-03-12T19:30:00Z"),
  status: "draft",
  totalCapacity: 900,
  feeOverrideBps: null,
  requireHolderNames: true,
  requireAge18: true,
  allowTransfers: true,
  transferCutoffHours: 24,
  publishedAt: null,
  publishedBy: null,
  createdAt: CREATED,
  updatedAt: CREATED,
};

const types: TicketTypeWithInventory[] = [
  {
    id: TYPE_EARLY,
    eventId: EVENT_ID,
    organizationId: ORG_ID,
    name: "Early bird",
    description: "První vlna vstupenek.",
    vatRateBps: 1200,
    totalCapacity: 600,
    maxPerOrder: 8,
    sort: 0,
    createdAt: CREATED,
    capacity: 600,
    sold: 79,
    reserved: 4,
  },
  {
    id: TYPE_VIP,
    eventId: EVENT_ID,
    organizationId: ORG_ID,
    name: "VIP stůl",
    description: null,
    vatRateBps: 1200,
    totalCapacity: 100,
    maxPerOrder: 4,
    sort: 1,
    createdAt: CREATED,
    capacity: 100,
    sold: 0,
    reserved: 0,
  },
];

const wave = (id: string, typeId: string, price: number, sort: number, over: Partial<PriceWaveRow> = {}): PriceWaveRow => ({
  id,
  ticketTypeId: typeId,
  price,
  startsAt: new Date("2026-12-10T09:00:00Z"),
  endsAt: null,
  capacity: null,
  soldCount: 0,
  reservedCount: 0,
  sort,
  createdAt: CREATED,
  ...over,
});

const waves: PriceWaveRow[] = [
  wave("00000000-0000-4000-8000-0000000000c1", TYPE_EARLY, 49_900, 0, { capacity: 200, soldCount: 79, reservedCount: 4, endsAt: new Date("2027-01-31T22:59:00Z") }),
  wave("00000000-0000-4000-8000-0000000000c2", TYPE_EARLY, 69_900, 1, { startsAt: new Date("2027-01-31T23:00:00Z") }),
  wave("00000000-0000-4000-8000-0000000000c3", TYPE_VIP, 250_000, 0),
];

const promos: PromoCodeRow[] = [
  {
    id: "00000000-0000-4000-8000-0000000000d1",
    eventId: EVENT_ID,
    organizationId: ORG_ID,
    code: "JARO10",
    type: "percent",
    value: 1000,
    maxUses: 100,
    usedCount: 0,
    validFrom: null,
    validTo: new Date("2027-02-28T22:59:00Z"),
    ticketTypeIds: [TYPE_EARLY],
    createdAt: CREATED,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d2",
    eventId: EVENT_ID,
    organizationId: ORG_ID,
    code: "PARTNER",
    type: "fixed",
    value: 20_000,
    maxUses: null,
    usedCount: 12,
    validFrom: null,
    validTo: null,
    ticketTypeIds: [],
    createdAt: CREATED,
  },
];

const ticketActions: TicketsTabActions = {
  createType: saved,
  updateType: () => saved,
  deleteType: doneFor,
  createWave: () => saved,
  updateWave: () => saved,
  deleteWave: doneFor,
  reorderWaves: doneFor,
  createPromo: saved,
  updatePromo: () => saved,
  deletePromo: doneFor,
  endPromo: doneFor,
};

const listRows: EventListRow[] = [
  { id: "1", name: "Noční vlna", status: "on_sale", dateLabel: "pá 12. 3. 2027 · 21:00", coverUrl: null, sold: 79, capacity: 900, href: "#" },
  { id: "2", name: "Zlatý sklep", status: "sold_out", dateLabel: "so 20. 3. 2027 · 20:00", coverUrl: null, sold: 300, capacity: 300, href: "#" },
  { id: "3", name: "Lodní horečka", status: "draft", dateLabel: "pá 2. 4. 2027 · 22:00", coverUrl: null, sold: 0, capacity: 0, href: "#" },
];

const ORDER: readonly ChecklistKey[] = ["stripe", "contracts", "billing", "ticket_types", "ends_at", "starts_future", "capacity", "cover"];

const missingItems: ChecklistItem[] = [
  { key: "stripe", href: "#" },
  { key: "contracts", href: "#" },
  { key: "cover", href: "#" },
];

const STRIPE_LABELS: Record<AccountUiState, string[]> = {
  none: [],
  incomplete: ["Bankovní účet pro výplaty", "Údaje o zástupci"],
  pending: [],
  active: [],
  restricted: ["Údaje o společnosti"],
};

const tabToView: Partial<Record<EventDetailTab, PreviewView>> = {
  details: "details",
  tickets: "tickets",
  settings: "settings",
  review: "review",
};

const viewToTab: Partial<Record<PreviewView, EventDetailTab>> = {
  details: "details",
  tickets: "tickets",
  settings: "settings",
  review: "review",
  "review-ready": "review",
};

export function EventsPreview({
  view,
  listTab,
  stripeState,
}: {
  view: PreviewView;
  listTab: EventListTab;
  stripeState: AccountUiState;
}) {
  if (view === "list") {
    return <EventsList slug={SLUG} tab={listTab} rows={listTab === "past" ? [] : listRows} />;
  }

  if (view === "overview") {
    const items = orgOnboarding({
      org: {
        slug: SLUG,
        stripeChargesEnabled: false,
        legalName: "Demo Club s.r.o.",
        ico: "12345678",
        street: "Nábřeží 12",
        city: "Praha",
        zip: "11000",
        invoicePrefix: "DEMO",
      },
      contractsAccepted: false,
      eventCount: 0,
    });
    return <OverviewPlaceholder orgName="Demo Club" onboarding={<OnboardingCard items={items} />} />;
  }

  if (view === "stripe") {
    return (
      <main className="space-y-6">
        <h1 className="font-display text-[32px]">{cs.payments.title}</h1>
        <StripeCard
          state={stripeState}
          requirementLabels={STRIPE_LABELS[stripeState]}
          syncedAtLabel={stripeState === "none" ? null : cs.payments.syncedAt("3. 12. 2026")}
          syncError={null}
          start={async () => ({ ok: true, message: "Přesměrování na Stripe." })}
          refresh={async () => ({ ok: true, message: cs.payments.refreshed })}
        />
      </main>
    );
  }

  const tab = viewToTab[view] ?? "details";
  const values = eventToFormValues(event);
  return (
    <main className="space-y-6">
      <EventHeader
        slug={SLUG}
        name={event.name}
        status="draft"
        summary="pá 12. 3. 2027 · 21:00 · Klub Přístav"
        tab={tab}
        tabHref={(key) => `/_dev/ui/events?view=${tabToView[key] ?? "details"}`}
      />
      {view === "details" ? (
        <DetailsTab
          values={values}
          venues={venues}
          coverUrl={null}
          actions={{ update: saved, uploadCover: saved, createVenue: saved }}
        />
      ) : null}
      {view === "tickets" ? (
        <TicketsTab eventCapacity={event.totalCapacity} types={types} waves={waves} promos={promos} now={new Date("2026-12-15T12:00:00Z")} actions={ticketActions} />
      ) : null}
      {view === "settings" ? (
        <SettingsTab values={values} venues={venues} feeOverrideBps={1000} actions={{ update: saved, setFeeOverride: saved }} />
      ) : null}
      {view === "review" || view === "review-ready" ? (
        <ReviewTab
          order={ORDER}
          status="draft"
          missing={view === "review" ? missingItems : []}
          canOpenSettings
          publicPath="/demo/nocni-vlna"
          actions={{ publish: saved, unpublish: done }}
        />
      ) : null}
    </main>
  );
}
