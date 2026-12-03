import { and, asc, desc, eq, inArray, notExists, or, sql, type SQL } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import {
  events,
  inventory,
  orderItems,
  orders,
  organizations,
  reservations,
  ticketTypes,
  venues,
} from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";
import type { EventFormInput } from "@/lib/validation/events";
import { uniqueEventSlug } from "./slug";

/**
 * Akce organizace (PHASE_1 krok 7). Všechny funkce dostávají `orgId` z guardu a filtrují jím
 * každý dotaz. Mutace se volají v transakci a zapisují právě 1 audit řádek.
 */

export type EventRow = typeof events.$inferSelect;

/**
 * Plně kvalifikované `events.id` pro korelované poddotazy: bez JOINu by Drizzle vypsal jen `"id"`
 * a uvnitř poddotazu by se navázalo na `ticket_types.id`.
 */
const eventIdRef = sql.raw(`"events"."id"`);

/** Pole akce, která mění formulář „Údaje / Nastavení" (ne slug, stav, poplatek). */
const EVENT_FIELDS = [
  "name",
  "description",
  "venueId",
  "startsAt",
  "endsAt",
  "doorsAt",
  "totalCapacity",
  "requireHolderNames",
  "requireAge18",
  "allowTransfers",
  "transferCutoffHours",
] as const satisfies readonly (keyof EventFormInput & keyof EventRow)[];

const sameValue = (a: unknown, b: unknown): boolean =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

function pickEventFields(input: EventFormInput): Pick<EventRow, (typeof EVENT_FIELDS)[number]> {
  return {
    name: input.name,
    description: input.description,
    venueId: input.venueId,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    doorsAt: input.doorsAt,
    totalCapacity: input.totalCapacity,
    requireHolderNames: input.requireHolderNames,
    requireAge18: input.requireAge18,
    allowTransfers: input.allowTransfers,
    transferCutoffHours: input.transferCutoffHours,
  };
}

async function venueBelongsToOrg(tx: AnyTx, orgId: string, venueId: string | null): Promise<boolean> {
  if (venueId === null) return true;
  const [row] = await tx
    .select({ id: venues.id })
    .from(venues)
    .where(and(eq(venues.id, venueId), eq(venues.organizationId, orgId)));
  return Boolean(row);
}

/** Součet kapacit kategorií akce (SQL `SUM`). Volat se zamčeným řádkem akce. */
export async function sumTicketTypeCapacity(tx: AnyTx, orgId: string, eventId: string): Promise<number> {
  const [row] = await tx
    .select({ sum: sql<number>`coalesce(sum(${ticketTypes.totalCapacity}), 0)::int` })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)));
  return Number(row?.sum ?? 0);
}

export type CreateDraftEventResult =
  | { ok: true; id: string; slug: string }
  | { ok: false; reason: "org_not_found" | "venue_not_found" };

/**
 * Nový koncept akce. Řádek organizace se zamkne, aby souběžné zakládání nevybralo stejný slug.
 */
export async function createDraftEvent(
  tx: AnyTx,
  params: { orgId: string; actorId: string; input: EventFormInput },
): Promise<CreateDraftEventResult> {
  const { orgId, actorId, input } = params;
  const [org] = await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .for("update");
  if (!org) return { ok: false, reason: "org_not_found" };
  if (!(await venueBelongsToOrg(tx, orgId, input.venueId))) return { ok: false, reason: "venue_not_found" };

  const slug = await uniqueEventSlug(tx, orgId, input.name);
  const fields = pickEventFields(input);
  const [row] = await tx
    .insert(events)
    .values({ organizationId: orgId, slug, status: "draft", ...fields })
    .returning({ id: events.id });
  if (!row) throw new Error("event insert failed");

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "event.create",
    entity: "event",
    entityId: row.id,
    diff: { slug, ...fields },
  });
  return { ok: true, id: row.id, slug };
}

export type UpdateEventResult =
  | { ok: true; changed: boolean; slug: string }
  | { ok: false; reason: "not_found" | "venue_not_found" }
  | { ok: false; reason: "capacity_below_categories"; sum: number };

/**
 * Úprava údajů akce. Řádek akce se zamkne (`FOR UPDATE`), takže snížení `total_capacity` pod
 * součet kapacit kategorií nemůže proběhnout souběžně se založením kategorie (krok 8).
 * Slug se mění s názvem jen u konceptu, který nikdy nebyl zveřejněn.
 */
export async function updateEvent(
  tx: AnyTx,
  params: { orgId: string; eventId: string; actorId: string; input: EventFormInput },
): Promise<UpdateEventResult> {
  const { orgId, eventId, actorId, input } = params;
  const [org] = await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .for("update");
  if (!org) return { ok: false, reason: "not_found" };
  const [current] = await tx
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .for("update");
  if (!current) return { ok: false, reason: "not_found" };
  if (!(await venueBelongsToOrg(tx, orgId, input.venueId))) return { ok: false, reason: "venue_not_found" };

  if (input.totalCapacity < current.totalCapacity) {
    const sum = await sumTicketTypeCapacity(tx, orgId, eventId);
    if (input.totalCapacity < sum) return { ok: false, reason: "capacity_below_categories", sum };
  }

  const fields = pickEventFields(input);
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of EVENT_FIELDS) {
    if (!sameValue(current[field], fields[field])) diff[field] = { from: current[field], to: fields[field] };
  }
  let slug = current.slug;
  if (diff.name && current.status === "draft" && current.publishedAt === null) {
    slug = await uniqueEventSlug(tx, orgId, input.name, eventId);
    if (slug !== current.slug) diff.slug = { from: current.slug, to: slug };
  }
  if (Object.keys(diff).length === 0) return { ok: true, changed: false, slug };

  await tx
    .update(events)
    .set({ ...fields, slug, updatedAt: sql`now()` })
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)));
  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "event.update",
    entity: "event",
    entityId: eventId,
    diff,
  });
  return { ok: true, changed: true, slug };
}

export type DeleteDraftEventResult = { ok: true } | { ok: false; reason: "not_found" | "not_deletable" };

/**
 * Smaže koncept. Jeden DELETE s podmínkami (koncept, žádný prodej ani rezervace v inventory,
 * žádná objednávka ani rezervace akce), takže souběžný prodej mezi čtením a mazáním nic neohrozí.
 * Řádky inventory se předem zamknou, aby DELETE viděl i právě dokončenou rezervaci.
 */
export async function deleteDraftEvent(
  tx: AnyTx,
  params: { orgId: string; eventId: string; actorId: string },
): Promise<DeleteDraftEventResult> {
  const { orgId, eventId, actorId } = params;
  const [current] = await tx
    .select({ id: events.id, slug: events.slug, name: events.name })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .for("update");
  if (!current) return { ok: false, reason: "not_found" };

  const typeIds = tx
    .select({ id: ticketTypes.id })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)));
  await tx.select({ id: inventory.ticketTypeId }).from(inventory).where(inArray(inventory.ticketTypeId, typeIds)).for("update");

  const deleted = await tx
    .delete(events)
    .where(
      and(
        eq(events.id, eventId),
        eq(events.organizationId, orgId),
        eq(events.status, "draft"),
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
        notExists(tx.select({ one: sql`1` }).from(orders).where(sql`${orders.eventId} = ${eventIdRef}`)),
        notExists(tx.select({ one: sql`1` }).from(reservations).where(sql`${reservations.eventId} = ${eventIdRef}`)),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(orderItems)
            .innerJoin(ticketTypes, eq(ticketTypes.id, orderItems.ticketTypeId))
            .where(sql`${ticketTypes.eventId} = ${eventIdRef}`),
        ),
      ),
    )
    .returning({ id: events.id });
  if (deleted.length === 0) return { ok: false, reason: "not_deletable" };

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "event.delete",
    entity: "event",
    entityId: eventId,
    diff: { slug: current.slug, name: current.name },
  });
  return { ok: true };
}

export type EventTab = "active" | "drafts" | "past";

export type EventListItem = Pick<
  EventRow,
  "id" | "slug" | "name" | "status" | "startsAt" | "endsAt" | "coverImage" | "totalCapacity"
> & { sold: number; capacity: number; venueName: string | null; venueCity: string | null };

/** Konec akce pro rozdělení do záložek: `ends_at`, jinak `starts_at`. */
const effectiveEnd = sql`coalesce(${events.endsAt}, ${events.startsAt})`;

function tabFilter(tab: EventTab, now: Date): SQL | undefined {
  const at = now.toISOString();
  switch (tab) {
    case "drafts":
      return eq(events.status, "draft");
    case "active":
      return and(
        inArray(events.status, ["published", "sold_out"]),
        sql`${effectiveEnd} >= ${at}::timestamptz`,
      );
    case "past":
      return or(
        inArray(events.status, ["ended", "cancelled"]),
        and(inArray(events.status, ["published", "sold_out"]), sql`${effectiveEnd} < ${at}::timestamptz`),
      );
  }
}

/** Seznam akcí organizace pro záložku, s prodejem a kapacitou z `inventory`. */
export async function listEvents(db: AnyDb, orgId: string, tab: EventTab, now: Date = new Date()): Promise<EventListItem[]> {
  const rows = await db
    .select({
      id: events.id,
      slug: events.slug,
      name: events.name,
      status: events.status,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      coverImage: events.coverImage,
      totalCapacity: events.totalCapacity,
      venueName: venues.name,
      venueCity: venues.city,
      sold: sql<number>`coalesce((
        SELECT sum(${inventory.sold}) FROM ${inventory}
        JOIN ${ticketTypes} ON ${ticketTypes.id} = ${inventory.ticketTypeId}
        WHERE ${ticketTypes.eventId} = ${eventIdRef}
      ), 0)::int`,
      capacity: sql<number>`coalesce((
        SELECT sum(${inventory.capacity}) FROM ${inventory}
        JOIN ${ticketTypes} ON ${ticketTypes.id} = ${inventory.ticketTypeId}
        WHERE ${ticketTypes.eventId} = ${eventIdRef}
      ), 0)::int`,
    })
    .from(events)
    .leftJoin(venues, and(eq(venues.id, events.venueId), eq(venues.organizationId, events.organizationId)))
    .where(and(eq(events.organizationId, orgId), tabFilter(tab, now)))
    .orderBy(tab === "past" ? desc(events.startsAt) : asc(events.startsAt), asc(events.id));
  return rows.map((r) => ({ ...r, sold: Number(r.sold), capacity: Number(r.capacity) }));
}

/** Detail akce organizace; cizí nebo neexistující id → null (stránka/akce pak `notFound`). */
export async function getEvent(db: AnyDb, orgId: string, eventId: string): Promise<EventRow | null> {
  const [row] = await db
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)));
  return row ?? null;
}

export type SetFeeOverrideResult = { ok: true; changed: boolean } | { ok: false; reason: "not_found" };

/**
 * Přepis provize akce (jen platform admin, guard v akci). Akce se hledá podle id a slugu
 * organizace z URL, aby id z jiné organizace neprošlo.
 */
export async function setEventFeeOverride(
  tx: AnyTx,
  params: { orgSlug: string; eventId: string; actorId: string; feeOverrideBps: number | null },
): Promise<SetFeeOverrideResult> {
  const { orgSlug, eventId, actorId, feeOverrideBps } = params;
  const [current] = await tx
    .select({ id: events.id, organizationId: events.organizationId, feeOverrideBps: events.feeOverrideBps })
    .from(events)
    .innerJoin(organizations, eq(organizations.id, events.organizationId))
    .where(and(eq(events.id, eventId), eq(organizations.slug, orgSlug)))
    .for("update", { of: events });
  if (!current) return { ok: false, reason: "not_found" };
  if (current.feeOverrideBps === feeOverrideBps) return { ok: true, changed: false };

  await tx
    .update(events)
    .set({ feeOverrideBps, updatedAt: sql`now()` })
    .where(and(eq(events.id, eventId), eq(events.organizationId, current.organizationId)));
  await recordAudit(tx, {
    actorId,
    organizationId: current.organizationId,
    action: "event.fee_override",
    entity: "event",
    entityId: eventId,
    diff: { feeOverrideBps: { from: current.feeOverrideBps, to: feeOverrideBps } },
  });
  return { ok: true, changed: true };
}
