import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { events, promoCodes, ticketTypes } from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";
import { normalizePromoCode, type PromoCodeFormInput } from "@/lib/validation/promo-codes";

/**
 * Promo kódy akce (PHASE_1 krok 10, R5). Ve F1 jen definice; uplatnění a `used_count` jsou F2.
 * Zápisy zamykají řádek akce (stejné pořadí zámků jako kategorie), takže kontrola, že
 * `ticket_type_ids` patří k akci, platí i proti souběžnému smazání kategorie.
 * Kód se ukládá velkými písmeny, unikát `(event_id, upper(code))` hlídá i DB index.
 */

export type PromoCodeRow = typeof promoCodes.$inferSelect;

export async function listPromos(db: AnyDb, orgId: string, eventId: string): Promise<PromoCodeRow[]> {
  return db
    .select()
    .from(promoCodes)
    .where(and(eq(promoCodes.eventId, eventId), eq(promoCodes.organizationId, orgId)))
    .orderBy(asc(promoCodes.code), asc(promoCodes.id));
}

async function lockEvent(tx: AnyTx, orgId: string, eventId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
    .for("update");
  return Boolean(row);
}

/** Všechny kategorie existují, patří k akci a organizaci (prázdné pole = všechny kategorie). */
async function ticketTypesBelongToEvent(tx: AnyTx, orgId: string, eventId: string, ids: readonly string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const [row] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(ticketTypes)
    .where(
      and(
        inArray(ticketTypes.id, [...ids]),
        eq(ticketTypes.eventId, eventId),
        eq(ticketTypes.organizationId, orgId),
      ),
    );
  return Number(row?.count ?? 0) === new Set(ids).size;
}

async function codeTaken(tx: AnyTx, eventId: string, code: string, exceptId?: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: promoCodes.id })
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.eventId, eventId),
        sql`upper(${promoCodes.code}) = ${code}`,
        exceptId ? sql`${promoCodes.id} <> ${exceptId}` : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export type CreatePromoResult =
  | { ok: true; id: string }
  | { ok: false; reason: "not_found" | "invalid_ticket_types" }
  | { ok: false; reason: "duplicate_code"; code: string };

export async function createPromo(
  tx: AnyTx,
  params: { orgId: string; eventId: string; actorId: string; input: PromoCodeFormInput },
): Promise<CreatePromoResult> {
  const { orgId, eventId, actorId, input } = params;
  const code = normalizePromoCode(input.code);
  if (!(await lockEvent(tx, orgId, eventId))) return { ok: false, reason: "not_found" };
  if (!(await ticketTypesBelongToEvent(tx, orgId, eventId, input.ticketTypeIds))) {
    return { ok: false, reason: "invalid_ticket_types" };
  }

  const fields = {
    code,
    type: input.type,
    value: input.value,
    maxUses: input.maxUses,
    validFrom: input.validFrom,
    validTo: input.validTo,
    ticketTypeIds: [...input.ticketTypeIds],
  };
  // Unikát (event_id, upper(code)): konflikt = kód už v akci existuje (žádná výjimka, žádný zápis).
  const [row] = await tx
    .insert(promoCodes)
    .values({ eventId, organizationId: orgId, ...fields })
    .onConflictDoNothing()
    .returning({ id: promoCodes.id });
  if (!row) return { ok: false, reason: "duplicate_code", code };

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "promo_code.create",
    entity: "promo_code",
    entityId: row.id,
    diff: { eventId, ...fields },
  });
  return { ok: true, id: row.id };
}

export type UpdatePromoResult =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "not_found" | "invalid_ticket_types" }
  | { ok: false; reason: "duplicate_code"; code: string }
  | { ok: false; reason: "max_uses_below_used"; used: number };

const PROMO_FIELDS = ["code", "type", "value", "maxUses", "validFrom", "validTo"] as const;

const sameValue = (a: unknown, b: unknown): boolean =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

/**
 * Úprava kódu. Snížení `max_uses` pod `used_count` odmítne podmínka téhož `UPDATE`
 * (souběžné uplatnění kódu ve F2 se vyhodnotí na aktuálním řádku).
 */
export async function updatePromo(
  tx: AnyTx,
  params: { orgId: string; promoId: string; actorId: string; input: PromoCodeFormInput },
): Promise<UpdatePromoResult> {
  const { orgId, promoId, actorId, input } = params;
  const code = normalizePromoCode(input.code);
  const [found] = await tx
    .select({ eventId: promoCodes.eventId })
    .from(promoCodes)
    .where(and(eq(promoCodes.id, promoId), eq(promoCodes.organizationId, orgId)));
  if (!found) return { ok: false, reason: "not_found" };
  if (!(await lockEvent(tx, orgId, found.eventId))) return { ok: false, reason: "not_found" };
  const [current] = await tx
    .select()
    .from(promoCodes)
    .where(and(eq(promoCodes.id, promoId), eq(promoCodes.organizationId, orgId)));
  if (!current) return { ok: false, reason: "not_found" };
  if (!(await ticketTypesBelongToEvent(tx, orgId, current.eventId, input.ticketTypeIds))) {
    return { ok: false, reason: "invalid_ticket_types" };
  }
  if (code !== current.code.toUpperCase() && (await codeTaken(tx, current.eventId, code, promoId))) {
    return { ok: false, reason: "duplicate_code", code };
  }

  const next = { ...input, code };
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of PROMO_FIELDS) {
    if (!sameValue(current[field], next[field])) diff[field] = { from: current[field], to: next[field] };
  }
  if (!sameIds(current.ticketTypeIds, input.ticketTypeIds)) {
    diff.ticketTypeIds = { from: current.ticketTypeIds, to: input.ticketTypeIds };
  }
  if (Object.keys(diff).length === 0) return { ok: true, changed: false };

  const updated = await tx
    .update(promoCodes)
    .set({
      code,
      type: input.type,
      value: input.value,
      maxUses: input.maxUses,
      validFrom: input.validFrom,
      validTo: input.validTo,
      ticketTypeIds: [...input.ticketTypeIds],
    })
    .where(
      and(
        eq(promoCodes.id, promoId),
        eq(promoCodes.organizationId, orgId),
        input.maxUses === null ? undefined : sql`${promoCodes.usedCount} <= ${input.maxUses}`,
      ),
    )
    .returning({ id: promoCodes.id });
  if (updated.length === 0) {
    const [now] = await tx.select({ used: promoCodes.usedCount }).from(promoCodes).where(eq(promoCodes.id, promoId));
    return { ok: false, reason: "max_uses_below_used", used: now?.used ?? 0 };
  }

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "promo_code.update",
    entity: "promo_code",
    entityId: promoId,
    diff,
  });
  return { ok: true, changed: true };
}

export type DeletePromoResult = { ok: true } | { ok: false; reason: "not_found" | "in_use" };

/** Smaže jen nepoužitý kód (`used_count = 0` v podmínce DELETE); použitý jde jen ukončit. */
export async function deletePromo(
  tx: AnyTx,
  params: { orgId: string; promoId: string; actorId: string },
): Promise<DeletePromoResult> {
  const { orgId, promoId, actorId } = params;
  const deleted = await tx
    .delete(promoCodes)
    .where(and(eq(promoCodes.id, promoId), eq(promoCodes.organizationId, orgId), eq(promoCodes.usedCount, 0)))
    .returning({ id: promoCodes.id, code: promoCodes.code, eventId: promoCodes.eventId });
  const row = deleted[0];
  if (!row) {
    const [exists] = await tx
      .select({ id: promoCodes.id })
      .from(promoCodes)
      .where(and(eq(promoCodes.id, promoId), eq(promoCodes.organizationId, orgId)));
    return { ok: false, reason: exists ? "in_use" : "not_found" };
  }

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "promo_code.delete",
    entity: "promo_code",
    entityId: promoId,
    diff: { eventId: row.eventId, code: row.code },
  });
  return { ok: true };
}

export type EndPromoResult = { ok: true; changed: boolean } | { ok: false; reason: "not_found" };

/** Ukončí platnost kódu teď (`valid_to = now()`); už ukončený kód se nemění. */
export async function endPromo(
  tx: AnyTx,
  params: { orgId: string; promoId: string; actorId: string },
): Promise<EndPromoResult> {
  const { orgId, promoId, actorId } = params;
  const [current] = await tx
    .select({ id: promoCodes.id, validTo: promoCodes.validTo })
    .from(promoCodes)
    .where(and(eq(promoCodes.id, promoId), eq(promoCodes.organizationId, orgId)));
  if (!current) return { ok: false, reason: "not_found" };

  const updated = await tx
    .update(promoCodes)
    .set({ validTo: sql`now()` })
    .where(
      and(
        eq(promoCodes.id, promoId),
        eq(promoCodes.organizationId, orgId),
        or(isNull(promoCodes.validTo), sql`${promoCodes.validTo} > now()`),
      ),
    )
    .returning({ validTo: promoCodes.validTo });
  if (updated.length === 0) return { ok: true, changed: false };

  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "promo_code.end",
    entity: "promo_code",
    entityId: promoId,
    diff: { validTo: { from: current.validTo, to: updated[0]?.validTo ?? null } },
  });
  return { ok: true, changed: true };
}
