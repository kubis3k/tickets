import { and, asc, eq, notExists, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { events, orderItems, priceWaves, ticketTypes } from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";
import type { PriceWaveFormInput, ReorderWavesInput } from "@/lib/validation/price-waves";

/**
 * Cenové vlny (PHASE_1 krok 9, R4). Vlna nemá vlastní `organization_id`, proto každý dotaz jde
 * přes `ticket_types.organization_id`. Zápisy zamykají řádek akce (stejné pořadí zámků jako
 * `lib/inventory/capacity.ts`), takže kapacita vlny ≤ kapacita kategorie platí i při souběhu.
 * Omezení po prvním prodeji/rezervaci jsou podmínky téhož `UPDATE`/`DELETE` (atomicky).
 */

export type PriceWaveRow = typeof priceWaves.$inferSelect;

export type WaveLike = Pick<
  PriceWaveRow,
  "id" | "sort" | "startsAt" | "endsAt" | "capacity" | "soldCount" | "reservedCount"
>;

function compareWaves(a: WaveLike, b: WaveLike): number {
  if (a.sort !== b.sort) return a.sort - b.sort;
  const byStart = a.startsAt.getTime() - b.startsAt.getTime();
  if (byStart !== 0) return byStart;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Aktivní vlna (R4): první podle `(sort, starts_at, id)`, pro kterou platí `starts_at ≤ now`,
 * `ends_at` je null nebo `now < ends_at` a `capacity` je null nebo `sold + reserved < capacity`.
 * Tím jde vyjádřit „do data nebo do X ks, co nastane dřív". Žádná nevyhovuje → `null`.
 */
export function selectActiveWave<T extends WaveLike>(waves: readonly T[], now: Date): T | null {
  const at = now.getTime();
  const sorted = [...waves].sort(compareWaves);
  for (const wave of sorted) {
    if (wave.startsAt.getTime() > at) continue;
    if (wave.endsAt !== null && at >= wave.endsAt.getTime()) continue;
    if (wave.capacity !== null && wave.soldCount + wave.reservedCount >= wave.capacity) continue;
    return wave;
  }
  return null;
}

/** Vlny všech kategorií akce organizace, seřazené podle kategorie a R4. */
export async function listWavesForEvent(db: AnyDb, orgId: string, eventId: string): Promise<PriceWaveRow[]> {
  const rows = await db
    .select({ wave: priceWaves })
    .from(priceWaves)
    .innerJoin(ticketTypes, eq(ticketTypes.id, priceWaves.ticketTypeId))
    .where(and(eq(ticketTypes.eventId, eventId), eq(ticketTypes.organizationId, orgId)))
    .orderBy(asc(ticketTypes.sort), asc(ticketTypes.id), asc(priceWaves.sort), asc(priceWaves.startsAt), asc(priceWaves.id));
  return rows.map((r) => r.wave);
}

/** Kategorie organizace se zamčeným řádkem akce; po zámku čte aktuální kapacitu kategorie. */
async function lockTicketType(tx: AnyTx, orgId: string, ticketTypeId: string) {
  const [found] = await tx
    .select({ eventId: ticketTypes.eventId })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.organizationId, orgId)));
  if (!found) return null;
  const [event] = await tx
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, found.eventId), eq(events.organizationId, orgId)))
    .for("update");
  if (!event) return null;
  const [tt] = await tx
    .select({ id: ticketTypes.id, eventId: ticketTypes.eventId, totalCapacity: ticketTypes.totalCapacity })
    .from(ticketTypes)
    .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.organizationId, orgId)));
  return tt ?? null;
}

/** Vlna organizace (přes JOIN na kategorii) → id její kategorie. */
async function findWave(tx: AnyTx, orgId: string, waveId: string) {
  const [row] = await tx
    .select({ ticketTypeId: priceWaves.ticketTypeId })
    .from(priceWaves)
    .innerJoin(ticketTypes, eq(ticketTypes.id, priceWaves.ticketTypeId))
    .where(and(eq(priceWaves.id, waveId), eq(ticketTypes.organizationId, orgId)));
  return row ?? null;
}

export type CreateWaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "wave_capacity_exceeds"; max: number };

export async function createWave(
  tx: AnyTx,
  params: { orgId: string; ticketTypeId: string; actorId: string; input: PriceWaveFormInput },
): Promise<CreateWaveResult> {
  const { orgId, ticketTypeId, actorId, input } = params;
  const tt = await lockTicketType(tx, orgId, ticketTypeId);
  if (!tt) return { ok: false, reason: "not_found" };
  if (input.capacity !== null && input.capacity > tt.totalCapacity) {
    return { ok: false, reason: "wave_capacity_exceeds", max: tt.totalCapacity };
  }

  const [next] = await tx
    .select({ sort: sql<number>`(coalesce(max(${priceWaves.sort}), -1) + 1)::int` })
    .from(priceWaves)
    .where(eq(priceWaves.ticketTypeId, tt.id));
  const [row] = await tx
    .insert(priceWaves)
    .values({
      ticketTypeId: tt.id,
      price: input.price,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      capacity: input.capacity,
      sort: Number(next?.sort ?? 0),
    })
    .returning({ id: priceWaves.id });
  if (!row) throw new Error("price wave insert failed");

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "price_wave.create",
    entity: "price_wave",
    entityId: row.id,
    diff: { ticketTypeId: tt.id, ...input },
  });
  return { ok: true, id: row.id };
}

export type UpdateWaveResult =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "not_found" | "wave_locked" }
  | { ok: false; reason: "wave_capacity_exceeds"; max: number }
  | { ok: false; reason: "capacity_below_used"; used: number };

const WAVE_FIELDS = ["price", "startsAt", "endsAt", "capacity"] as const satisfies readonly (keyof PriceWaveFormInput & keyof PriceWaveRow)[];

const sameValue = (a: unknown, b: unknown): boolean =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;

/**
 * Úprava vlny. Cena a `starts_at` se po prvním prodeji/rezervaci nezmění: podmínka
 * `sold_count = 0 AND reserved_count = 0` je součástí `UPDATE` (souběžná rezervace se vyhodnotí
 * na aktuálním řádku). Kapacita nesmí pod prodané + rezervované ani nad kapacitu kategorie.
 */
export async function updateWave(
  tx: AnyTx,
  params: { orgId: string; waveId: string; actorId: string; input: PriceWaveFormInput },
): Promise<UpdateWaveResult> {
  const { orgId, waveId, actorId, input } = params;
  const found = await findWave(tx, orgId, waveId);
  if (!found) return { ok: false, reason: "not_found" };
  const tt = await lockTicketType(tx, orgId, found.ticketTypeId);
  if (!tt) return { ok: false, reason: "not_found" };
  if (input.capacity !== null && input.capacity > tt.totalCapacity) {
    return { ok: false, reason: "wave_capacity_exceeds", max: tt.totalCapacity };
  }
  const [current] = await tx
    .select()
    .from(priceWaves)
    .where(and(eq(priceWaves.id, waveId), eq(priceWaves.ticketTypeId, tt.id)));
  if (!current) return { ok: false, reason: "not_found" };

  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of WAVE_FIELDS) {
    if (!sameValue(current[field], input[field])) diff[field] = { from: current[field], to: input[field] };
  }
  if (Object.keys(diff).length === 0) return { ok: true, changed: false };

  const pricingChange = Boolean(diff.price || diff.startsAt);
  const updated = await tx
    .update(priceWaves)
    .set({ price: input.price, startsAt: input.startsAt, endsAt: input.endsAt, capacity: input.capacity })
    .where(
      and(
        eq(priceWaves.id, waveId),
        eq(priceWaves.ticketTypeId, tt.id),
        pricingChange ? sql`${priceWaves.soldCount} = 0 AND ${priceWaves.reservedCount} = 0` : undefined,
        input.capacity === null
          ? undefined
          : sql`${priceWaves.soldCount} + ${priceWaves.reservedCount} <= ${input.capacity}`,
      ),
    )
    .returning({ id: priceWaves.id });
  if (updated.length === 0) {
    const [now] = await tx
      .select({ sold: priceWaves.soldCount, reserved: priceWaves.reservedCount })
      .from(priceWaves)
      .where(eq(priceWaves.id, waveId));
    const used = (now?.sold ?? 0) + (now?.reserved ?? 0);
    if (pricingChange && used > 0) return { ok: false, reason: "wave_locked" };
    return { ok: false, reason: "capacity_below_used", used };
  }

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "price_wave.update",
    entity: "price_wave",
    entityId: waveId,
    diff,
  });
  return { ok: true, changed: true };
}

/** Plně kvalifikované `price_waves.id` pro korelovaný poddotaz v DELETE. */
const waveIdRef = sql.raw(`"price_waves"."id"`);

export type DeleteWaveResult = { ok: true } | { ok: false; reason: "not_found" | "wave_locked" };

/** Smaže vlnu jen bez prodeje, rezervace a položek objednávek (jeden DELETE s podmínkami). */
export async function deleteWave(
  tx: AnyTx,
  params: { orgId: string; waveId: string; actorId: string },
): Promise<DeleteWaveResult> {
  const { orgId, waveId, actorId } = params;
  const found = await findWave(tx, orgId, waveId);
  if (!found) return { ok: false, reason: "not_found" };
  const tt = await lockTicketType(tx, orgId, found.ticketTypeId);
  if (!tt) return { ok: false, reason: "not_found" };

  const deleted = await tx
    .delete(priceWaves)
    .where(
      and(
        eq(priceWaves.id, waveId),
        eq(priceWaves.ticketTypeId, tt.id),
        sql`${priceWaves.soldCount} = 0 AND ${priceWaves.reservedCount} = 0`,
        notExists(tx.select({ one: sql`1` }).from(orderItems).where(sql`${orderItems.priceWaveId} = ${waveIdRef}`)),
      ),
    )
    .returning({ id: priceWaves.id, price: priceWaves.price });
  if (deleted.length === 0) return { ok: false, reason: "wave_locked" };

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "price_wave.delete",
    entity: "price_wave",
    entityId: waveId,
    diff: { ticketTypeId: tt.id, price: deleted[0]?.price },
  });
  return { ok: true };
}

export type ReorderWavesResult = { ok: true; changed: boolean } | { ok: false; reason: "not_found" | "invalid_order" };

/** Nové pořadí vln kategorie; `waveIds` musí být přesně všechny vlny kategorie. */
export async function reorderWaves(
  tx: AnyTx,
  params: { orgId: string; actorId: string; input: ReorderWavesInput },
): Promise<ReorderWavesResult> {
  const { orgId, actorId, input } = params;
  const tt = await lockTicketType(tx, orgId, input.ticketTypeId);
  if (!tt) return { ok: false, reason: "not_found" };

  const current = await tx
    .select({ id: priceWaves.id, sort: priceWaves.sort, startsAt: priceWaves.startsAt })
    .from(priceWaves)
    .where(eq(priceWaves.ticketTypeId, tt.id))
    .orderBy(asc(priceWaves.sort), asc(priceWaves.startsAt), asc(priceWaves.id));
  const known = new Set(current.map((w) => w.id));
  if (current.length !== input.waveIds.length || !input.waveIds.every((id) => known.has(id))) {
    return { ok: false, reason: "invalid_order" };
  }
  const unchanged = current.every((w, i) => w.id === input.waveIds[i] && w.sort === i);
  if (unchanged) return { ok: true, changed: false };

  for (const [index, id] of input.waveIds.entries()) {
    await tx
      .update(priceWaves)
      .set({ sort: index })
      .where(and(eq(priceWaves.id, id), eq(priceWaves.ticketTypeId, tt.id)));
  }
  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "price_wave.reorder",
    entity: "ticket_type",
    entityId: tt.id,
    diff: { from: current.map((w) => w.id), to: input.waveIds },
  });
  return { ok: true, changed: true };
}
