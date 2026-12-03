import { randomUUID } from "node:crypto";
import { events, inventory, priceWaves, ticketTypes } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";
import type { TicketTypeFormInput } from "@/lib/validation/ticket-types";
import { seedAppUser, seedOrg } from "./fixtures";

/** Organizace + člen (výchozí role staff) pro testy služeb akcí. */
export async function seedOrgWithMember(db: AnyDb, role: "owner" | "staff" | "door" = "staff") {
  const org = await seedOrg(db);
  const actor = await seedAppUser(db, `${role}-${randomUUID().slice(0, 8)}@x.test`, { orgId: org.id, role });
  return { org, actor };
}

/** Koncept akce přímo v DB (bez služby a auditu). */
export async function seedEvent(db: AnyDb, orgId: string, totalCapacity = 100): Promise<string> {
  const [row] = await db
    .insert(events)
    .values({
      organizationId: orgId,
      slug: `akce-${randomUUID().slice(0, 8)}`,
      name: "Akce",
      startsAt: new Date("2030-07-01T18:00:00Z"),
      totalCapacity,
    })
    .returning({ id: events.id });
  if (!row) throw new Error("seedEvent failed");
  return row.id;
}

/** Kategorie + inventory přímo v DB (pro testy vln a promo); `sold`/`reserved` volitelně. */
export async function seedTicketType(
  db: AnyDb,
  orgId: string,
  eventId: string,
  opts: { capacity?: number; sold?: number; reserved?: number } = {},
): Promise<string> {
  const capacity = opts.capacity ?? 10;
  const [row] = await db
    .insert(ticketTypes)
    .values({ eventId, organizationId: orgId, name: "Kategorie", totalCapacity: capacity })
    .returning({ id: ticketTypes.id });
  if (!row) throw new Error("seedTicketType failed");
  await db
    .insert(inventory)
    .values({ ticketTypeId: row.id, capacity, sold: opts.sold ?? 0, reserved: opts.reserved ?? 0 });
  return row.id;
}

/** Vlna přímo v DB. */
export async function seedWave(
  db: AnyDb,
  ticketTypeId: string,
  opts: { price?: number; capacity?: number | null; soldCount?: number; reservedCount?: number; sort?: number } = {},
): Promise<string> {
  const [row] = await db
    .insert(priceWaves)
    .values({
      ticketTypeId,
      price: opts.price ?? 50_000,
      startsAt: new Date("2030-01-01T00:00:00Z"),
      capacity: opts.capacity ?? null,
      soldCount: opts.soldCount ?? 0,
      reservedCount: opts.reservedCount ?? 0,
      sort: opts.sort ?? 0,
    })
    .returning({ id: priceWaves.id });
  if (!row) throw new Error("seedWave failed");
  return row.id;
}

export const ticketTypeInput = (over: Partial<TicketTypeFormInput> = {}): TicketTypeFormInput => ({
  name: "Stání",
  description: null,
  vatRateBps: 1200,
  totalCapacity: 10,
  maxPerOrder: 10,
  ...over,
});
