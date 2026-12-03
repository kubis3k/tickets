import { and, asc, eq, gt, notExists, or, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { events, inventory, orderItems, priceWaves, promoCodes, tickets, ticketTypes } from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";
import type { TicketTypeFormInput } from "@/lib/validation/ticket-types";

/**
 * Kategorie vstupenek a jejich kapacita (PHASE_1 krok 8). `inventory` je jediný zdroj pravdy:
 * vzniká ve stejné transakci jako `ticket_types` a `capacity` se mění jen atomickým
 * `UPDATE … WHERE sold + reserved <= $n`. Pořadí zámků: řádek akce → řádek inventory
 * (stejně jako `updateEvent`), takže souběžné operace nad jednou akcí se serializují bez deadlocku.
 * Všechny funkce volat v transakci; `orgId` je vždy z guardu.
 */

export type TicketTypeRow = typeof ticketTypes.$inferSelect;
export type TicketTypeWithInventory = TicketTypeRow & { capacity: number; sold: number; reserved: number };

/** Plně kvalifikované `ticket_types.id` pro korelované poddotazy v DELETE. */
const ticketTypeIdRef = sql.raw(`"ticket_types"."id"`);

async function lockEvent(tx: AnyTx, orgId: string, eventId: string) {
  const [row] = await tx
    .select({ id: events.id, totalCapacity: events.totalCapacity })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .for("update");
  return row ?? null;
}

async function findTicketType(tx: AnyTx, orgId: string, ticketTypeId: string) {
  const [row] = await tx
    .select({ id: ticketTypes.id, eventId: ticketTypes.eventId })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.organizationId, orgId)));
  return row ?? null;
}

/** Kategorie akce s kapacitou z `inventory`, v pořadí `sort`. */
export async function listTicketTypes(db: AnyDb, orgId: string, eventId: string): Promise<TicketTypeWithInventory[]> {
  const rows = await db
    .select({ tt: ticketTypes, capacity: inventory.capacity, sold: inventory.sold, reserved: inventory.reserved })
    .from(ticketTypes)
    .innerJoin(inventory, eq(inventory.ticketTypeId, ticketTypes.id))
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)))
    .orderBy(asc(ticketTypes.sort), asc(ticketTypes.createdAt), asc(ticketTypes.id));
  return rows.map((r) => ({ ...r.tt, capacity: r.capacity, sold: r.sold, reserved: r.reserved }));
}

export type CreateTicketTypeResult =
  | { ok: true; id: string }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "exceeds_event_capacity"; available: number };

/**
 * Nová kategorie + její `inventory(capacity = n)` v jedné transakci. Řádek akce je zamčený
 * a podmínka `SUM(ticket_types.total_capacity) + n ≤ events.total_capacity` se vyhodnotí v SQL.
 */
export async function createTicketType(
  tx: AnyTx,
  params: { orgId: string; eventId: string; actorId: string; input: TicketTypeFormInput },
): Promise<CreateTicketTypeResult> {
  const { orgId, eventId, actorId, input } = params;
  const n = input.totalCapacity;
  if (!(await lockEvent(tx, orgId, eventId))) return { ok: false, reason: "not_found" };

  const [check] = await tx
    .select({
      fits: sql<boolean>`coalesce(sum(${ticketTypes.totalCapacity}), 0) + ${n}::int <= ${events.totalCapacity}`,
      available: sql<number>`(${events.totalCapacity} - coalesce(sum(${ticketTypes.totalCapacity}), 0))::int`,
      nextSort: sql<number>`(coalesce(max(${ticketTypes.sort}), -1) + 1)::int`,
    })
    .from(events)
    .leftJoin(ticketTypes, eq(ticketTypes.eventId, events.id))
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .groupBy(events.totalCapacity);
  if (!check) return { ok: false, reason: "not_found" };
  if (!check.fits) return { ok: false, reason: "exceeds_event_capacity", available: Math.max(0, Number(check.available)) };

  const [row] = await tx
    .insert(ticketTypes)
    .values({
      eventId,
      organizationId: orgId,
      name: input.name,
      description: input.description,
      vatRateBps: input.vatRateBps,
      totalCapacity: n,
      maxPerOrder: input.maxPerOrder,
      sort: Number(check.nextSort),
    })
    .returning({ id: ticketTypes.id });
  if (!row) throw new Error("ticket type insert failed");
  await tx.insert(inventory).values({ ticketTypeId: row.id, capacity: n });

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "ticket_type.create",
    entity: "ticket_type",
    entityId: row.id,
    diff: { eventId, ...input },
  });
  return { ok: true, id: row.id };
}

export type UpdateTicketTypeResult =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "not_found" | "vat_locked" }
  | { ok: false; reason: "exceeds_event_capacity"; available: number }
  | { ok: false; reason: "capacity_below_used"; used: number }
  | { ok: false; reason: "capacity_below_wave"; wave: number };

const TT_FIELDS = ["name", "description", "vatRateBps", "totalCapacity", "maxPerOrder"] as const satisfies readonly (keyof TicketTypeFormInput & keyof TicketTypeRow)[];

/**
 * Úprava kategorie včetně kapacity. Kapacita: zvýšení musí vejít do `events.total_capacity`,
 * snížení nesmí pod kapacitu žádné vlny a `inventory` se mění jen atomicky
 * `UPDATE … WHERE sold + reserved <= $n`. DPH po prvním prodeji/rezervaci zakázaná.
 * Jakékoli odmítnutí nastane před prvním zápisem, takže data zůstanou beze změny.
 */
export async function updateTicketType(
  tx: AnyTx,
  params: { orgId: string; ticketTypeId: string; actorId: string; input: TicketTypeFormInput },
): Promise<UpdateTicketTypeResult> {
  const { orgId, ticketTypeId, actorId, input } = params;
  const found = await findTicketType(tx, orgId, ticketTypeId);
  if (!found) return { ok: false, reason: "not_found" };
  const event = await lockEvent(tx, orgId, found.eventId);
  if (!event) return { ok: false, reason: "not_found" };

  const [current] = await tx
    .select()
    .from(ticketTypes)
    .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.organizationId, orgId)));
  // Zámek inventory: souběžná rezervace (F2) počká, takže kontrola DPH vidí aktuální sold/reserved.
  const [inv] = await tx.select().from(inventory).where(eq(inventory.ticketTypeId, ticketTypeId)).for("update");
  if (!current || !inv) return { ok: false, reason: "not_found" };

  const n = input.totalCapacity;
  if (input.vatRateBps !== current.vatRateBps && inv.sold + inv.reserved > 0) {
    return { ok: false, reason: "vat_locked" };
  }
  if (n > current.totalCapacity) {
    const [check] = await tx
      .select({
        others: sql<number>`coalesce(sum(${ticketTypes.totalCapacity}), 0)::int`,
      })
      .from(ticketTypes)
      .where(
        and(
          eq(ticketTypes.eventId, found.eventId),
          eq(ticketTypes.organizationId, orgId),
          sql`${ticketTypes.id} <> ${ticketTypeId}`,
        ),
      );
    const others = Number(check?.others ?? 0);
    if (others + n > event.totalCapacity) {
      return { ok: false, reason: "exceeds_event_capacity", available: Math.max(0, event.totalCapacity - others) };
    }
  }
  if (n < current.totalCapacity) {
    const [wave] = await tx
      .select({ capacity: priceWaves.capacity })
      .from(priceWaves)
      .where(and(eq(priceWaves.ticketTypeId, ticketTypeId), gt(priceWaves.capacity, n)))
      .orderBy(sql`${priceWaves.capacity} DESC`)
      .limit(1);
    if (wave?.capacity != null) return { ok: false, reason: "capacity_below_wave", wave: wave.capacity };
  }

  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of TT_FIELDS) {
    if (current[field] !== input[field]) diff[field] = { from: current[field], to: input[field] };
  }
  if (Object.keys(diff).length === 0) return { ok: true, changed: false };

  if (n !== inv.capacity) {
    const updated = await tx
      .update(inventory)
      .set({ capacity: n, updatedAt: sql`now()` })
      .where(and(eq(inventory.ticketTypeId, ticketTypeId), sql`${inventory.sold} + ${inventory.reserved} <= ${n}`))
      .returning({ id: inventory.ticketTypeId });
    if (updated.length === 0) return { ok: false, reason: "capacity_below_used", used: inv.sold + inv.reserved };
  }
  await tx
    .update(ticketTypes)
    .set({
      name: input.name,
      description: input.description,
      vatRateBps: input.vatRateBps,
      totalCapacity: n,
      maxPerOrder: input.maxPerOrder,
    })
    .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.organizationId, orgId)));

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "ticket_type.update",
    entity: "ticket_type",
    entityId: ticketTypeId,
    diff,
  });
  return { ok: true, changed: true };
}

/** Změna jen kapacity kategorie (ostatní pole beze změny); pravidla viz `updateTicketType`. */
export async function setTicketTypeCapacity(
  tx: AnyTx,
  params: { orgId: string; ticketTypeId: string; actorId: string; capacity: number },
): Promise<UpdateTicketTypeResult> {
  const [current] = await tx
    .select()
    .from(ticketTypes)
    .where(and(eq(ticketTypes.id, params.ticketTypeId), eq(ticketTypes.organizationId, params.orgId)));
  if (!current) return { ok: false, reason: "not_found" };
  return updateTicketType(tx, {
    orgId: params.orgId,
    ticketTypeId: params.ticketTypeId,
    actorId: params.actorId,
    input: {
      name: current.name,
      description: current.description,
      vatRateBps: current.vatRateBps,
      totalCapacity: params.capacity,
      maxPerOrder: current.maxPerOrder,
    },
  });
}

export type DeleteTicketTypeResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "in_use" | "promo_exclusive" };

/**
 * Smaže kategorii jen bez prodeje, rezervace a objednávek (jeden DELETE s podmínkami po zamčení
 * inventory) a ve stejné transakci ji odebere z `promo_codes.ticket_type_ids`.
 * Odchylka od zadání: kategorii, která je JEDINOU kategorií promo kódu, smazat nejde.
 * `array_remove` by nechal prázdné pole, které znamená „platí pro všechny kategorie",
 * a omezený kód by se tak tiše rozšířil na celou akci.
 */
export async function deleteTicketType(
  tx: AnyTx,
  params: { orgId: string; ticketTypeId: string; actorId: string },
): Promise<DeleteTicketTypeResult> {
  const { orgId, ticketTypeId, actorId } = params;
  const found = await findTicketType(tx, orgId, ticketTypeId);
  if (!found) return { ok: false, reason: "not_found" };
  if (!(await lockEvent(tx, orgId, found.eventId))) return { ok: false, reason: "not_found" };
  await tx.select({ id: inventory.ticketTypeId }).from(inventory).where(eq(inventory.ticketTypeId, ticketTypeId)).for("update");

  const [exclusive] = await tx
    .select({ id: promoCodes.id })
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.eventId, found.eventId),
        eq(promoCodes.organizationId, orgId),
        sql`array_remove(${promoCodes.ticketTypeIds}, ${ticketTypeId}::uuid) = '{}'::uuid[] AND cardinality(${promoCodes.ticketTypeIds}) > 0`,
      ),
    )
    .limit(1);
  if (exclusive) return { ok: false, reason: "promo_exclusive" };

  const deleted = await tx
    .delete(ticketTypes)
    .where(
      and(
        eq(ticketTypes.id, ticketTypeId),
        eq(ticketTypes.organizationId, orgId),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(inventory)
            .where(
              and(
                sql`${inventory.ticketTypeId} = ${ticketTypeIdRef}`,
                or(sql`${inventory.sold} > 0`, sql`${inventory.reserved} > 0`),
              ),
            ),
        ),
        notExists(tx.select({ one: sql`1` }).from(orderItems).where(sql`${orderItems.ticketTypeId} = ${ticketTypeIdRef}`)),
        notExists(tx.select({ one: sql`1` }).from(tickets).where(sql`${tickets.ticketTypeId} = ${ticketTypeIdRef}`)),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(priceWaves)
            .where(
              and(
                sql`${priceWaves.ticketTypeId} = ${ticketTypeIdRef}`,
                or(sql`${priceWaves.soldCount} > 0`, sql`${priceWaves.reservedCount} > 0`),
              ),
            ),
        ),
      ),
    )
    .returning({ id: ticketTypes.id, name: ticketTypes.name });
  if (deleted.length === 0) return { ok: false, reason: "in_use" };

  const promos = await tx
    .update(promoCodes)
    .set({ ticketTypeIds: sql`array_remove(${promoCodes.ticketTypeIds}, ${ticketTypeId}::uuid)` })
    .where(
      and(
        eq(promoCodes.eventId, found.eventId),
        eq(promoCodes.organizationId, orgId),
        sql`${ticketTypeId}::uuid = ANY(${promoCodes.ticketTypeIds})`,
      ),
    )
    .returning({ id: promoCodes.id });

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "ticket_type.delete",
    entity: "ticket_type",
    entityId: ticketTypeId,
    diff: { eventId: found.eventId, name: deleted[0]?.name, promoCodesUpdated: promos.map((p) => p.id) },
  });
  return { ok: true };
}
