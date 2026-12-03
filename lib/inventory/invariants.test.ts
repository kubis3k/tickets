import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { events, inventory, priceWaves, ticketTypes } from "@/lib/db/schema";
import { createDraftEvent, updateEvent } from "@/lib/events/service";
import { createWave, updateWave } from "@/lib/pricing/waves";
import type { EventFormInput } from "@/lib/validation/events";
import { seedEvent, seedOrgWithMember, seedTicketType, ticketTypeInput } from "@/test/db/event-fixtures";
import { createTestDb } from "@/test/db/pglite";
import { createTicketType, deleteTicketType, setTicketTypeCapacity, updateTicketType } from "./capacity";

/**
 * Invarianty kapacity (PHASE_1) ověřené po KAŽDÉ operaci náhodné (seedované) sekvence:
 *  - inventory.capacity = ticket_types.total_capacity
 *  - SUM(ticket_types.total_capacity) <= events.total_capacity
 *  - sold + reserved <= inventory.capacity
 *  - capacity vlny <= capacity kategorie
 * Odmítnutá operace nesmí změnit nic. PGlite je jedno spojení, takže pravé souběhy tu nejsou
 * (viz sekce NEPOKRYTO ve zprávě testera); zámky ověřuje analýza pořadí zámků + test proti Postgresu.
 */
let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const eventInput = (over: Partial<EventFormInput> = {}): EventFormInput => ({
  name: "Akce",
  description: null,
  venueId: null,
  startsAt: new Date("2030-07-01T18:00:00Z"),
  endsAt: new Date("2030-07-01T22:00:00Z"),
  doorsAt: null,
  totalCapacity: 100,
  requireHolderNames: false,
  requireAge18: false,
  allowTransfers: false,
  transferCutoffHours: 0,
  ...over,
});

async function snapshot(eventId: string) {
  const [ev] = await t.db.select().from(events).where(eq(events.id, eventId));
  const types = await t.db
    .select({ id: ticketTypes.id, total: ticketTypes.totalCapacity, inv: inventory })
    .from(ticketTypes)
    .leftJoin(inventory, eq(inventory.ticketTypeId, ticketTypes.id))
    .where(eq(ticketTypes.eventId, eventId));
  const waves = await t.db
    .select({ w: priceWaves, ttCap: ticketTypes.totalCapacity })
    .from(priceWaves)
    .innerJoin(ticketTypes, eq(ticketTypes.id, priceWaves.ticketTypeId))
    .where(eq(ticketTypes.eventId, eventId));
  return { ev: ev!, types, waves };
}

async function expectInvariants(eventId: string, label: string) {
  const { ev, types, waves } = await snapshot(eventId);
  expect(types.reduce((s, r) => s + r.total, 0), `${label}: součet kategorií`).toBeLessThanOrEqual(ev.totalCapacity);
  for (const r of types) {
    expect(r.inv, `${label}: inventory existuje`).not.toBeNull();
    expect(r.inv!.capacity, `${label}: inventory = kategorie`).toBe(r.total);
    expect(r.inv!.sold + r.inv!.reserved, `${label}: prodáno+rezervováno`).toBeLessThanOrEqual(r.inv!.capacity);
  }
  for (const { w, ttCap } of waves) {
    if (w.capacity !== null) expect(w.capacity, `${label}: vlna ≤ kategorie`).toBeLessThanOrEqual(ttCap);
    if (w.capacity !== null) expect(w.soldCount + w.reservedCount).toBeLessThanOrEqual(w.capacity);
  }
}

describe("invarianty kapacity: náhodné sekvence operací", () => {
  it.each([0xa11ce, 0xb0b, 0xc0ffee])("seed %i: invarianty drží po každém kroku", async (seed) => {
    const rnd = mulberry32(seed);
    const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
    const { org, actor } = await seedOrgWithMember(t.db, "owner");
    const eventId = await seedEvent(t.db, org.id, 100);
    const ids = { orgId: org.id, actorId: actor };

    for (let step = 0; step < 60; step += 1) {
      const types = (await snapshot(eventId)).types;
      const pick = types.length ? types[int(0, types.length - 1)]! : null;
      const op = int(0, 7);
      const before = JSON.stringify(await snapshot(eventId));
      let rejected = false;

      if (op === 0 || !pick) {
        const r = await t.db.transaction((tx) =>
          createTicketType(tx, { ...ids, eventId, input: ticketTypeInput({ totalCapacity: int(1, 60) }) }),
        );
        rejected = !r.ok;
      } else if (op === 1) {
        const r = await t.db.transaction((tx) =>
          setTicketTypeCapacity(tx, { ...ids, ticketTypeId: pick.id, capacity: int(1, 80) }),
        );
        rejected = !r.ok;
      } else if (op === 2) {
        const r = await t.db.transaction((tx) =>
          updateEvent(tx, { ...ids, eventId, input: eventInput({ totalCapacity: int(1, 150) }) }),
        );
        rejected = !r.ok;
      } else if (op === 3) {
        const r = await t.db.transaction((tx) =>
          createWave(tx, {
            ...ids,
            ticketTypeId: pick.id,
            input: {
              price: int(1_500, 100_000),
              startsAt: new Date("2030-01-01T00:00:00Z"),
              endsAt: null,
              capacity: rnd() < 0.5 ? null : int(1, 70),
            },
          }),
        );
        rejected = !r.ok;
      } else if (op === 4) {
        const [wave] = await t.db.select().from(priceWaves).where(eq(priceWaves.ticketTypeId, pick.id));
        if (!wave) continue;
        const r = await t.db.transaction((tx) =>
          updateWave(tx, {
            ...ids,
            waveId: wave.id,
            input: { price: wave.price, startsAt: wave.startsAt, endsAt: wave.endsAt, capacity: rnd() < 0.3 ? null : int(1, 70) },
          }),
        );
        rejected = !r.ok;
      } else if (op === 5) {
        // simulace prodeje / rezervace (F2): jen v rámci kapacity, jako to udělá atomický UPDATE
        const n = int(1, 5);
        await t.db
          .update(inventory)
          .set({ sold: sql`${inventory.sold} + ${n}` })
          .where(sql`${inventory.ticketTypeId} = ${pick.id} AND ${inventory.sold} + ${inventory.reserved} + ${n} <= ${inventory.capacity}`);
        continue;
      } else if (op === 6) {
        const r = await t.db.transaction((tx) => deleteTicketType(tx, { ...ids, ticketTypeId: pick.id }));
        rejected = !r.ok;
      } else {
        const r = await t.db.transaction((tx) =>
          updateTicketType(tx, {
            ...ids,
            ticketTypeId: pick.id,
            input: ticketTypeInput({ totalCapacity: int(1, 80), vatRateBps: [0, 1200, 2100][int(0, 2)]! }),
          }),
        );
        rejected = !r.ok;
      }

      await expectInvariants(eventId, `seed ${seed} krok ${step} op ${op}`);
      if (rejected) {
        expect(JSON.stringify(await snapshot(eventId)), `krok ${step} op ${op}: odmítnutí nesmí nic změnit`).toBe(before);
      }
    }
  }, 120_000);

  it("snížení total_capacity akce pod součet kategorií se sold/reserved: odmítnuto, inventory beze změny", async () => {
    const { org, actor } = await seedOrgWithMember(t.db, "owner");
    const eventId = await seedEvent(t.db, org.id, 100);
    await seedTicketType(t.db, org.id, eventId, { capacity: 40, sold: 10, reserved: 5 });
    await seedTicketType(t.db, org.id, eventId, { capacity: 50, sold: 0, reserved: 0 });
    const r = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId, actorId: actor, input: eventInput({ totalCapacity: 89 }) }),
    );
    expect(r).toEqual({ ok: false, reason: "capacity_below_categories", sum: 90 });
    await expectInvariants(eventId, "po odmítnutí");
  });

  it("vlna s capacity = kapacita kategorie projde, +1 ne; snížení kategorie pod vlnu ne", async () => {
    const { org, actor } = await seedOrgWithMember(t.db, "owner");
    const eventId = await seedEvent(t.db, org.id, 100);
    const ttId = await seedTicketType(t.db, org.id, eventId, { capacity: 20 });
    const base = { price: 50_000, startsAt: new Date("2030-01-01T00:00:00Z"), endsAt: null };
    const ok = await t.db.transaction((tx) =>
      createWave(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, input: { ...base, capacity: 20 } }),
    );
    const over = await t.db.transaction((tx) =>
      createWave(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, input: { ...base, capacity: 21 } }),
    );
    expect(ok.ok).toBe(true);
    expect(over).toMatchObject({ ok: false, reason: "wave_capacity_exceeds", max: 20 });
    const shrink = await t.db.transaction((tx) =>
      setTicketTypeCapacity(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, capacity: 19 }),
    );
    expect(shrink).toMatchObject({ ok: false, reason: "capacity_below_wave", wave: 20 });
    await expectInvariants(eventId, "vlna na hraně");
  });
});

describe("fee override: běžné mutace akce ho nemění", () => {
  it("createDraftEvent / updateEvent ignorují podstrčené feeOverrideBps (jen setEventFeeOverride)", async () => {
    const { org, actor } = await seedOrgWithMember(t.db, "owner");
    const sneaky = { ...eventInput(), feeOverrideBps: 0, fee_override_bps: 0 } as EventFormInput;
    const created = await t.db.transaction((tx) => createDraftEvent(tx, { orgId: org.id, actorId: actor, input: sneaky }));
    if (!created.ok) throw new Error("create");
    const read = async () =>
      (await t.db.select({ f: events.feeOverrideBps }).from(events).where(eq(events.id, created.id)))[0]!.f;
    expect(await read()).toBeNull();
    await t.db.update(events).set({ feeOverrideBps: 700 }).where(eq(events.id, created.id));
    await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: created.id, actorId: actor, input: { ...sneaky, name: "Přejmenováno" } }),
    );
    expect(await read()).toBe(700);
  });
});
