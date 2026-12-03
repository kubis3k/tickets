import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, priceWaves } from "@/lib/db/schema";
import type { PriceWaveFormInput } from "@/lib/validation/price-waves";
import { seedEvent, seedOrgWithMember, seedTicketType, seedWave } from "@/test/db/event-fixtures";
import { createTestDb } from "@/test/db/pglite";
import {
  createWave,
  deleteWave,
  listWavesForEvent,
  reorderWaves,
  selectActiveWave,
  updateWave,
  type WaveLike,
} from "./waves";

const d = (iso: string) => new Date(iso);

const w = (id: string, over: Partial<WaveLike> = {}): WaveLike => ({
  id,
  sort: 0,
  startsAt: d("2030-01-01T00:00:00Z"),
  endsAt: null,
  capacity: null,
  soldCount: 0,
  reservedCount: 0,
  ...over,
});

describe("selectActiveWave (R4)", () => {
  const early = w("a", { sort: 0, endsAt: d("2030-03-01T00:00:00Z"), capacity: 100 });
  const regular = w("b", { sort: 1 });

  it.each<[string, WaveLike[], string, string | null]>([
    ["žádné vlny", [], "2030-02-01T00:00:00Z", null],
    ["první vlna podle sort", [regular, early], "2030-02-01T00:00:00Z", "a"],
    ["datum vypršelo → další vlna", [early, regular], "2030-03-01T00:00:00Z", "b"],
    ["těsně před koncem první vlny", [early, regular], "2030-02-28T23:59:59Z", "a"],
    [
      "vyprodáno dřív než datum → další vlna",
      [{ ...early, soldCount: 60, reservedCount: 40 }, regular],
      "2030-02-01T00:00:00Z",
      "b",
    ],
    ["jeden kus volný → stále první", [{ ...early, soldCount: 99 }, regular], "2030-02-01T00:00:00Z", "a"],
    [
      "rezervace se počítají do vyprodání",
      [{ ...early, reservedCount: 100 }, regular],
      "2030-02-01T00:00:00Z",
      "b",
    ],
    [
      "mezera mezi vlnami → žádná aktivní",
      [
        w("a", { endsAt: d("2030-02-01T00:00:00Z") }),
        w("b", { sort: 1, startsAt: d("2030-03-01T00:00:00Z") }),
      ],
      "2030-02-15T00:00:00Z",
      null,
    ],
    ["před začátkem všech vln → žádná", [w("a", { startsAt: d("2030-05-01T00:00:00Z") })], "2030-02-01T00:00:00Z", null],
    ["starts_at = now → aktivní", [w("a", { startsAt: d("2030-02-01T00:00:00Z") })], "2030-02-01T00:00:00Z", "a"],
    [
      "shodné sort → rozhoduje starts_at",
      [w("x", { startsAt: d("2030-01-15T00:00:00Z") }), w("y", { startsAt: d("2030-01-10T00:00:00Z") })],
      "2030-02-01T00:00:00Z",
      "y",
    ],
    [
      "shodné sort i starts_at → rozhoduje id",
      [w("b2"), w("a1")],
      "2030-02-01T00:00:00Z",
      "a1",
    ],
    [
      "nižší sort, i když začíná později",
      [w("p", { sort: 1, startsAt: d("2030-01-01T00:00:00Z") }), w("q", { sort: 0, startsAt: d("2030-01-20T00:00:00Z") })],
      "2030-02-01T00:00:00Z",
      "q",
    ],
    [
      "všechny vyprodané → žádná",
      [w("a", { capacity: 1, soldCount: 1 }), w("b", { sort: 1, capacity: 2, reservedCount: 2 })],
      "2030-02-01T00:00:00Z",
      null,
    ],
  ])("%s", (_name, waves, now, expected) => {
    expect(selectActiveWave(waves, d(now))?.id ?? null).toBe(expected);
  });

  it("nemutuje vstupní pole", () => {
    const input = [regular, early];
    selectActiveWave(input, d("2030-02-01T00:00:00Z"));
    expect(input.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const audits = async (orgId: string, action: string) =>
  (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, orgId))).filter((a) => a.action === action);

const waveInput = (over: Partial<PriceWaveFormInput> = {}): PriceWaveFormInput => ({
  price: 50_000,
  startsAt: d("2030-01-01T00:00:00Z"),
  endsAt: null,
  capacity: null,
  ...over,
});

async function setup(ttOpts: { capacity?: number } = {}) {
  const { org, actor } = await seedOrgWithMember(t.db);
  const eventId = await seedEvent(t.db, org.id, 100);
  const ttId = await seedTicketType(t.db, org.id, eventId, ttOpts);
  return { org, actor, eventId, ttId };
}

const getWave = async (id: string) => (await t.db.select().from(priceWaves).where(eq(priceWaves.id, id)))[0];

describe("createWave", () => {
  it("vytvoří vlny s rostoucím sort, 1 audit na mutaci", async () => {
    const { org, actor, eventId, ttId } = await setup();
    const a = await t.db.transaction((tx) => createWave(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, input: waveInput() }));
    const b = await t.db.transaction((tx) =>
      createWave(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, input: waveInput({ price: 60_000 }) }),
    );
    if (!a.ok || !b.ok) throw new Error("create");
    expect((await listWavesForEvent(t.db, org.id, eventId)).map((x) => [x.id, x.sort])).toEqual([
      [a.id, 0],
      [b.id, 1],
    ]);
    expect(await audits(org.id, "price_wave.create")).toHaveLength(2);
  });

  it("kapacita vlny > kapacita kategorie → odmítnuto", async () => {
    const { org, actor, ttId } = await setup({ capacity: 10 });
    expect(
      await t.db.transaction((tx) =>
        createWave(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, input: waveInput({ capacity: 11 }) }),
      ),
    ).toEqual({ ok: false, reason: "wave_capacity_exceeds", max: 10 });
  });

  it("kategorie cizí organizace → not_found", async () => {
    const { ttId } = await setup();
    const other = await seedOrgWithMember(t.db);
    expect(
      await t.db.transaction((tx) => createWave(tx, { orgId: other.org.id, ticketTypeId: ttId, actorId: other.actor, input: waveInput() })),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("updateWave", () => {
  it("změna ceny s reserved_count > 0 → odmítnuto, data beze změny", async () => {
    const { org, actor, ttId } = await setup();
    const waveId = await seedWave(t.db, ttId, { price: 50_000, reservedCount: 1 });
    const res = await t.db.transaction((tx) =>
      updateWave(tx, { orgId: org.id, waveId, actorId: actor, input: waveInput({ price: 40_000 }) }),
    );
    expect(res).toEqual({ ok: false, reason: "wave_locked" });
    expect((await getWave(waveId))?.price).toBe(50_000);
    expect(await audits(org.id, "price_wave.update")).toHaveLength(0);
  });

  it("změna starts_at po prodeji → odmítnuto; konec a kapacita se změnit smí", async () => {
    const { org, actor, ttId } = await setup();
    const waveId = await seedWave(t.db, ttId, { soldCount: 2 });
    expect(
      await t.db.transaction((tx) =>
        updateWave(tx, { orgId: org.id, waveId, actorId: actor, input: waveInput({ startsAt: d("2030-01-02T00:00:00Z") }) }),
      ),
    ).toEqual({ ok: false, reason: "wave_locked" });
    expect(
      await t.db.transaction((tx) =>
        updateWave(tx, {
          orgId: org.id,
          waveId,
          actorId: actor,
          input: waveInput({ endsAt: d("2030-02-01T00:00:00Z"), capacity: 5 }),
        }),
      ),
    ).toEqual({ ok: true, changed: true });
    expect(await getWave(waveId)).toMatchObject({ price: 50_000, capacity: 5 });
    expect(await audits(org.id, "price_wave.update")).toHaveLength(1);
  });

  it("kapacita pod prodané + rezervované → odmítnuto", async () => {
    const { org, actor, ttId } = await setup();
    const waveId = await seedWave(t.db, ttId, { soldCount: 2, reservedCount: 2 });
    expect(
      await t.db.transaction((tx) => updateWave(tx, { orgId: org.id, waveId, actorId: actor, input: waveInput({ capacity: 3 }) })),
    ).toEqual({ ok: false, reason: "capacity_below_used", used: 4 });
    expect((await getWave(waveId))?.capacity).toBeNull();
  });

  it("bez prodeje jde změnit cena; beze změny → changed false bez auditu", async () => {
    const { org, actor, ttId } = await setup();
    const waveId = await seedWave(t.db, ttId);
    expect(
      await t.db.transaction((tx) => updateWave(tx, { orgId: org.id, waveId, actorId: actor, input: waveInput({ price: 45_000 }) })),
    ).toEqual({ ok: true, changed: true });
    expect(
      await t.db.transaction((tx) => updateWave(tx, { orgId: org.id, waveId, actorId: actor, input: waveInput({ price: 45_000 }) })),
    ).toEqual({ ok: true, changed: false });
    expect(await audits(org.id, "price_wave.update")).toHaveLength(1);
  });

  it("vlna cizí organizace → not_found", async () => {
    const { ttId } = await setup();
    const waveId = await seedWave(t.db, ttId);
    const other = await seedOrgWithMember(t.db);
    expect(
      await t.db.transaction((tx) =>
        updateWave(tx, { orgId: other.org.id, waveId, actorId: other.actor, input: waveInput({ price: 1_500 }) }),
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect((await getWave(waveId))?.price).toBe(50_000);
  });
});

describe("deleteWave / reorderWaves", () => {
  it("smazání bez prodeje projde, s rezervací ne", async () => {
    const { org, actor, ttId } = await setup();
    const free = await seedWave(t.db, ttId);
    const reserved = await seedWave(t.db, ttId, { reservedCount: 1, sort: 1 });
    expect(await t.db.transaction((tx) => deleteWave(tx, { orgId: org.id, waveId: free, actorId: actor }))).toEqual({ ok: true });
    expect(await t.db.transaction((tx) => deleteWave(tx, { orgId: org.id, waveId: reserved, actorId: actor }))).toEqual({
      ok: false,
      reason: "wave_locked",
    });
    expect(await getWave(free)).toBeUndefined();
    expect(await getWave(reserved)).toBeDefined();
    expect(await audits(org.id, "price_wave.delete")).toHaveLength(1);
  });

  it("vlna cizí organizace → not_found", async () => {
    const { ttId } = await setup();
    const waveId = await seedWave(t.db, ttId);
    const other = await seedOrgWithMember(t.db);
    expect(await t.db.transaction((tx) => deleteWave(tx, { orgId: other.org.id, waveId, actorId: other.actor }))).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("přeřazení: přesně všechny vlny kategorie, 1 audit řádek", async () => {
    const { org, actor, eventId, ttId } = await setup();
    const a = await seedWave(t.db, ttId, { sort: 0 });
    const b = await seedWave(t.db, ttId, { sort: 1 });
    const otherTt = await seedTicketType(t.db, org.id, eventId);
    const foreign = await seedWave(t.db, otherTt);

    expect(
      await t.db.transaction((tx) => reorderWaves(tx, { orgId: org.id, actorId: actor, input: { ticketTypeId: ttId, waveIds: [b] } })),
    ).toEqual({ ok: false, reason: "invalid_order" });
    expect(
      await t.db.transaction((tx) =>
        reorderWaves(tx, { orgId: org.id, actorId: actor, input: { ticketTypeId: ttId, waveIds: [b, foreign] } }),
      ),
    ).toEqual({ ok: false, reason: "invalid_order" });
    expect(
      await t.db.transaction((tx) => reorderWaves(tx, { orgId: org.id, actorId: actor, input: { ticketTypeId: ttId, waveIds: [b, a] } })),
    ).toEqual({ ok: true, changed: true });
    expect([(await getWave(b))?.sort, (await getWave(a))?.sort]).toEqual([0, 1]);
    expect(await audits(org.id, "price_wave.reorder")).toHaveLength(1);
  });
});
