import { and, eq, inArray, notExists, or, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { contractsValid, listAcceptances, type AcceptanceRow, type ContractVersion } from "@/lib/contracts/acceptances";
import { events, inventory, organizations, priceWaves, ticketTypes } from "@/lib/db/schema";
import type { AnyTx } from "@/lib/db/types";

/**
 * Zveřejnění akce (PHASE_1 krok 12, R6). Checklist je čistá funkce; `publishEvent` ho vyhodnotí
 * znovu v transakci nad zamčenými řádky organizace a akce (nikdy podle klienta). Ve F1 je zveřejnění
 * jen stav; `sold_out`, `ended`, `cancelled` přijdou později.
 */

export type ChecklistKey =
  | "stripe"
  | "contracts"
  | "billing"
  | "ticket_types"
  | "ends_at"
  | "starts_future"
  | "capacity"
  | "cover";

export type ChecklistItem = { key: ChecklistKey; href: string };

export type ChecklistOrg = {
  slug: string;
  stripeChargesEnabled: boolean;
  legalName: string | null;
  ico: string | null;
  street: string | null;
  city: string | null;
  zip: string | null;
  invoicePrefix: string | null;
};

export type ChecklistEvent = {
  id: string;
  startsAt: Date;
  endsAt: Date | null;
  totalCapacity: number;
  coverImage: string | null;
};

export type ChecklistTicketType = { id: string; totalCapacity: number };
export type ChecklistWave = { ticketTypeId: string };
export type ChecklistContracts = { current: readonly ContractVersion[]; accepted: readonly AcceptanceRow[] };

/** Pořadí položek = pořadí v UI „Kontrola". */
export const CHECKLIST_ORDER: readonly ChecklistKey[] = [
  "stripe",
  "contracts",
  "billing",
  "ticket_types",
  "ends_at",
  "starts_future",
  "capacity",
  "cover",
];

const filled = (v: string | null): boolean => v !== null && v.trim() !== "";

export function checklistHref(key: ChecklistKey, orgSlug: string, eventId: string): string {
  const org = `/admin/${encodeURIComponent(orgSlug)}`;
  const event = `${org}/events/${eventId}`;
  switch (key) {
    case "stripe":
      return `${org}/settings/payments`;
    case "contracts":
      return `${org}/settings/contracts`;
    case "billing":
      return `${org}/settings`;
    case "ticket_types":
    case "capacity":
      return `${event}?tab=tickets`;
    case "ends_at":
    case "starts_future":
    case "cover":
      return `${event}?tab=details`;
  }
}

/** Co chybí ke zveřejnění; prázdné pole = akci jde zveřejnit. */
export function publishChecklist(
  event: ChecklistEvent,
  org: ChecklistOrg,
  types: readonly ChecklistTicketType[],
  waves: readonly ChecklistWave[],
  contracts: ChecklistContracts,
  now: Date = new Date(),
): ChecklistItem[] {
  const typeIds = new Set(types.map((t) => t.id));
  const capacitySum = types.reduce((sum, t) => sum + t.totalCapacity, 0);
  const ok: Record<ChecklistKey, boolean> = {
    stripe: org.stripeChargesEnabled,
    contracts: contractsValid(contracts.current, contracts.accepted),
    billing: [org.legalName, org.ico, org.street, org.city, org.zip, org.invoicePrefix].every(filled),
    ticket_types: waves.some((w) => typeIds.has(w.ticketTypeId)),
    ends_at: event.endsAt !== null,
    starts_future: event.startsAt.getTime() > now.getTime(),
    capacity: capacitySum <= event.totalCapacity,
    cover: filled(event.coverImage),
  };
  return CHECKLIST_ORDER.filter((key) => !ok[key]).map((key) => ({
    key,
    href: checklistHref(key, org.slug, event.id),
  }));
}

/** Fakturační údaje a sazby DPH, které owner/staff při zveřejnění potvrdil (jdou do audit diff). */
type PublishSnapshot = {
  billing: Omit<ChecklistOrg, "slug" | "stripeChargesEnabled"> & { dic: string | null; vatPayer: boolean };
  vatRatesBps: number[];
};

async function loadChecklistData(tx: AnyTx, orgId: string, eventId: string) {
  const types = await tx
    .select({ id: ticketTypes.id, totalCapacity: ticketTypes.totalCapacity, vatRateBps: ticketTypes.vatRateBps })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)));
  // vlna nemá vlastní organization_id → vždy přes JOIN na ticket_types (krok 9)
  const waves = await tx
    .select({ ticketTypeId: priceWaves.ticketTypeId })
    .from(priceWaves)
    .innerJoin(ticketTypes, eq(ticketTypes.id, priceWaves.ticketTypeId))
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)));
  const accepted = await listAcceptances(tx, orgId);
  return { types, waves, accepted };
}

export type PublishResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "not_draft" }
  | { ok: false; reason: "checklist"; missing: ChecklistItem[] };

/**
 * Zveřejní koncept. Zámky: organizace (`FOR UPDATE`, stejné pořadí jako `updateEvent`) → akce.
 * Checklist se vyhodnotí nad daty v transakci; zápis `UPDATE … WHERE status = 'draft'`, takže
 * souběžné dvojí zveřejnění projde jednou a zapíše 1 audit řádek.
 */
export async function publishEvent(
  tx: AnyTx,
  params: {
    orgId: string;
    eventId: string;
    actorId: string;
    contracts: readonly ContractVersion[];
    now?: Date;
  },
): Promise<PublishResult> {
  const { orgId, eventId, actorId } = params;
  const now = params.now ?? new Date();
  const [org] = await tx
    .select({
      slug: organizations.slug,
      stripeChargesEnabled: organizations.stripeChargesEnabled,
      legalName: organizations.legalName,
      ico: organizations.ico,
      dic: organizations.dic,
      street: organizations.street,
      city: organizations.city,
      zip: organizations.zip,
      vatPayer: organizations.vatPayer,
      invoicePrefix: organizations.invoicePrefix,
    })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .for("update");
  if (!org) return { ok: false, reason: "not_found" };
  const [event] = await tx
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .for("update");
  if (!event) return { ok: false, reason: "not_found" };
  if (event.status !== "draft") return { ok: false, reason: "not_draft" };

  const { types, waves, accepted } = await loadChecklistData(tx, orgId, eventId);
  const missing = publishChecklist(event, org, types, waves, { current: params.contracts, accepted }, now);
  if (missing.length > 0) return { ok: false, reason: "checklist", missing };

  const updated = await tx
    .update(events)
    .set({ status: "published", publishedAt: now, publishedBy: actorId, updatedAt: sql`now()` })
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId), eq(events.status, "draft")))
    .returning({ id: events.id });
  if (updated.length === 0) return { ok: false, reason: "not_draft" };

  const snapshot: PublishSnapshot = {
    billing: {
      legalName: org.legalName,
      ico: org.ico,
      dic: org.dic,
      street: org.street,
      city: org.city,
      zip: org.zip,
      vatPayer: org.vatPayer,
      invoicePrefix: org.invoicePrefix,
    },
    vatRatesBps: [...new Set(types.map((t) => t.vatRateBps))].sort((a, b) => a - b),
  };
  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "event.publish",
    entity: "event",
    entityId: eventId,
    diff: {
      status: { from: "draft", to: "published" },
      confirmedBilling: snapshot.billing,
      confirmedVatRatesBps: snapshot.vatRatesBps,
    },
  });
  return { ok: true };
}

export type UnpublishResult = { ok: true } | { ok: false; reason: "not_found" | "not_published" | "has_sales" };

const eventIdRef = sql.raw(`"events"."id"`);

/**
 * Vrátí zveřejněnou akci do konceptu, jen když žádná kategorie nemá prodané ani rezervované kusy.
 * Jeden `UPDATE` s podmínkou nad `inventory` (řádky předem zamčené), takže souběžná rezervace
 * nemůže proklouznout. `published_at` zůstává, slug je po prvním zveřejnění neměnný.
 */
export async function unpublishEvent(
  tx: AnyTx,
  params: { orgId: string; eventId: string; actorId: string },
): Promise<UnpublishResult> {
  const { orgId, eventId, actorId } = params;
  const [event] = await tx
    .select({ id: events.id, status: events.status })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .for("update");
  if (!event) return { ok: false, reason: "not_found" };
  if (event.status !== "published") return { ok: false, reason: "not_published" };

  const typeIds = tx
    .select({ id: ticketTypes.id })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)));
  await tx.select({ id: inventory.ticketTypeId }).from(inventory).where(inArray(inventory.ticketTypeId, typeIds)).for("update");

  const updated = await tx
    .update(events)
    .set({ status: "draft", updatedAt: sql`now()` })
    .where(
      and(
        eq(events.id, eventId),
        eq(events.organizationId, orgId),
        eq(events.status, "published"),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(inventory)
            .innerJoin(ticketTypes, eq(ticketTypes.id, inventory.ticketTypeId))
            .where(
              and(
                sql`${ticketTypes.eventId} = ${eventIdRef}`,
                or(sql`${inventory.sold} > 0`, sql`${inventory.reserved} > 0`),
              ),
            ),
        ),
      ),
    )
    .returning({ id: events.id });
  if (updated.length === 0) return { ok: false, reason: "has_sales" };

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "event.unpublish",
    entity: "event",
    entityId: eventId,
    diff: { status: { from: "published", to: "draft" } },
  });
  return { ok: true };
}
