import { and, asc, eq } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { venues } from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";
import type { VenueFormInput } from "@/lib/validation/events";

export type Venue = typeof venues.$inferSelect;

/** Místa konání organizace (výběr v formuláři akce). */
export async function listVenues(db: AnyDb, orgId: string): Promise<Venue[]> {
  return db.select().from(venues).where(eq(venues.organizationId, orgId)).orderBy(asc(venues.name));
}

export type UpsertVenueResult = { ok: true; id: string; changed: boolean } | { ok: false; reason: "not_found" };

const VENUE_FIELDS = ["name", "address", "city", "capacity"] as const satisfies readonly (keyof VenueFormInput)[];

/**
 * Nové místo (`venueId` null) nebo úprava existujícího místa organizace. `orgId` je vždy z guardu;
 * cizí `venueId` → not_found. Audit ve stejné transakci, beze změny se nezapisuje nic.
 */
export async function upsertVenue(
  tx: AnyTx,
  params: { orgId: string; actorId: string; venueId: string | null; input: VenueFormInput },
): Promise<UpsertVenueResult> {
  const { orgId, actorId, venueId, input } = params;
  if (venueId === null) {
    const [row] = await tx
      .insert(venues)
      .values({ organizationId: orgId, ...input })
      .returning({ id: venues.id });
    if (!row) throw new Error("venue insert failed");
    await recordAudit(tx, {
      actorId,
      organizationId: orgId,
      action: "venue.create",
      entity: "venue",
      entityId: row.id,
      diff: { ...input },
    });
    return { ok: true, id: row.id, changed: true };
  }

  const [current] = await tx
    .select()
    .from(venues)
    .where(and(eq(venues.id, venueId), eq(venues.organizationId, orgId)))
    .for("update");
  if (!current) return { ok: false, reason: "not_found" };

  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of VENUE_FIELDS) {
    if (current[field] !== input[field]) diff[field] = { from: current[field], to: input[field] };
  }
  if (Object.keys(diff).length === 0) return { ok: true, id: venueId, changed: false };

  await tx
    .update(venues)
    .set({ ...input })
    .where(and(eq(venues.id, venueId), eq(venues.organizationId, orgId)));
  await recordAudit(tx, {
    actorId,
    organizationId: orgId,
    action: "venue.update",
    entity: "venue",
    entityId: venueId,
    diff,
  });
  return { ok: true, id: venueId, changed: true };
}
