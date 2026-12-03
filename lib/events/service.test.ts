import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, events, inventory, reservations, ticketTypes, venues } from "@/lib/db/schema";
import type { EventFormInput } from "@/lib/validation/events";
import { seedAppUser, seedOrg } from "@/test/db/fixtures";
import { createTestDb } from "@/test/db/pglite";
import {
  createDraftEvent,
  deleteDraftEvent,
  getEvent,
  listEvents,
  setEventFeeOverride,
  updateEvent,
} from "./service";
import { pickFreeSlug, slugify } from "./slug";
import { listVenues, upsertVenue } from "./venues";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const input = (over: Partial<EventFormInput> = {}): EventFormInput => ({
  name: "Letní koncert",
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

const auditsFor = async (orgId: string) =>
  t.db.select().from(auditLog).where(eq(auditLog.organizationId, orgId));

async function setup() {
  const org = await seedOrg(t.db);
  const actor = await seedAppUser(t.db, `u-${org.slug}@x.test`, { orgId: org.id, role: "staff" });
  return { org, actor };
}

async function create(orgId: string, actorId: string, over: Partial<EventFormInput> = {}) {
  const res = await t.db.transaction((tx) => createDraftEvent(tx, { orgId, actorId, input: input(over) }));
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe("slugify / pickFreeSlug", () => {
  it.each([
    ["Letní koncert 2030", "letni-koncert-2030"],
    ["  Žluťoučký kůň!!  ", "zlutoucky-kun"],
    ["***", "akce"],
    ["a".repeat(80), "a".repeat(60)],
  ])("%s → %s", (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });

  it("konflikt → -2, -3", () => {
    expect(pickFreeSlug("x", new Set())).toBe("x");
    expect(pickFreeSlug("x", new Set(["x"]))).toBe("x-2");
    expect(pickFreeSlug("x", new Set(["x", "x-2"]))).toBe("x-3");
  });
});

describe("createDraftEvent", () => {
  it("koncept se slugem, 1 audit řádek", async () => {
    const { org, actor } = await setup();
    const res = await create(org.id, actor);
    expect(res.slug).toBe("letni-koncert");
    const row = await getEvent(t.db, org.id, res.id);
    expect(row?.status).toBe("draft");
    expect(row?.organizationId).toBe(org.id);
    const audits = await auditsFor(org.id);
    expect(audits.map((a) => a.action)).toEqual(["event.create"]);
    expect(audits[0]?.actorId).toBe(actor);
  });

  it("stejný název v org → -2, -3; v jiné org znovu bez přípony", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const [a, b, c] = [await create(org.id, actor), await create(org.id, actor), await create(org.id, actor)];
    expect([a.slug, b.slug, c.slug]).toEqual(["letni-koncert", "letni-koncert-2", "letni-koncert-3"]);
    expect((await create(other.org.id, other.actor)).slug).toBe("letni-koncert");
  });

  it("souběžné zakládání stejného názvu → různé slugy", async () => {
    const { org, actor } = await setup();
    const results = await Promise.all(Array.from({ length: 5 }, () => create(org.id, actor)));
    expect(new Set(results.map((r) => r.slug)).size).toBe(5);
  });

  it("místo cizí organizace → venue_not_found, nic nezapsáno", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const venue = await t.db.transaction((tx) =>
      upsertVenue(tx, {
        orgId: other.org.id,
        actorId: other.actor,
        venueId: null,
        input: { name: "Cizí", address: null, city: null, capacity: null },
      }),
    );
    if (!venue.ok) throw new Error("venue");
    const res = await t.db.transaction((tx) =>
      createDraftEvent(tx, { orgId: org.id, actorId: actor, input: input({ venueId: venue.id }) }),
    );
    expect(res).toEqual({ ok: false, reason: "venue_not_found" });
    expect(await auditsFor(org.id)).toHaveLength(0);
  });
});

describe("updateEvent", () => {
  it("změna názvu konceptu změní slug; diff jen změněná pole; beze změny bez auditu", async () => {
    const { org, actor } = await setup();
    const { id } = await create(org.id, actor);
    const res = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: id, actorId: actor, input: input({ name: "Podzimní koncert" }) }),
    );
    expect(res).toEqual({ ok: true, changed: true, slug: "podzimni-koncert" });
    const audits = (await auditsFor(org.id)).filter((a) => a.action === "event.update");
    expect(audits).toHaveLength(1);
    expect(Object.keys(audits[0]?.diff ?? {}).sort()).toEqual(["name", "slug"]);

    const same = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: id, actorId: actor, input: input({ name: "Podzimní koncert" }) }),
    );
    expect(same).toEqual({ ok: true, changed: false, slug: "podzimni-koncert" });
    expect((await auditsFor(org.id)).filter((a) => a.action === "event.update")).toHaveLength(1);
  });

  it("po zveřejnění (published_at) se slug nemění", async () => {
    const { org, actor } = await setup();
    const { id } = await create(org.id, actor);
    await t.db.update(events).set({ publishedAt: new Date() }).where(eq(events.id, id));
    const res = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: id, actorId: actor, input: input({ name: "Jiný název" }) }),
    );
    expect(res).toMatchObject({ ok: true, slug: "letni-koncert" });
  });

  it("akce cizí organizace → not_found, data beze změny", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const { id } = await create(other.org.id, other.actor);
    const res = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: id, actorId: actor, input: input({ name: "Hack" }) }),
    );
    expect(res).toEqual({ ok: false, reason: "not_found" });
    expect((await getEvent(t.db, other.org.id, id))?.name).toBe("Letní koncert");
    expect(await getEvent(t.db, org.id, id)).toBeNull();
  });

  it("snížení total_capacity pod součet kategorií → odmítnuto", async () => {
    const { org, actor } = await setup();
    const { id } = await create(org.id, actor);
    await t.db.insert(ticketTypes).values({ eventId: id, organizationId: org.id, name: "A", totalCapacity: 60 });
    const res = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: id, actorId: actor, input: input({ totalCapacity: 59 }) }),
    );
    expect(res).toEqual({ ok: false, reason: "capacity_below_categories", sum: 60 });
    expect((await getEvent(t.db, org.id, id))?.totalCapacity).toBe(100);
    const ok = await t.db.transaction((tx) =>
      updateEvent(tx, { orgId: org.id, eventId: id, actorId: actor, input: input({ totalCapacity: 60 }) }),
    );
    expect(ok.ok).toBe(true);
  });
});

describe("deleteDraftEvent", () => {
  it("koncept bez prodeje → smazán, 1 audit řádek", async () => {
    const { org, actor } = await setup();
    const { id } = await create(org.id, actor);
    const res = await t.db.transaction((tx) => deleteDraftEvent(tx, { orgId: org.id, eventId: id, actorId: actor }));
    expect(res).toEqual({ ok: true });
    expect(await getEvent(t.db, org.id, id)).toBeNull();
    expect((await auditsFor(org.id)).filter((a) => a.action === "event.delete")).toHaveLength(1);
  });

  it("zveřejněná akce nebo kategorie s rezervací → not_deletable", async () => {
    const { org, actor } = await setup();
    const published = await create(org.id, actor);
    await t.db.update(events).set({ status: "published" }).where(eq(events.id, published.id));
    expect(
      await t.db.transaction((tx) => deleteDraftEvent(tx, { orgId: org.id, eventId: published.id, actorId: actor })),
    ).toEqual({ ok: false, reason: "not_deletable" });

    const reserved = await create(org.id, actor);
    const [tt] = await t.db
      .insert(ticketTypes)
      .values({ eventId: reserved.id, organizationId: org.id, name: "A", totalCapacity: 10 })
      .returning();
    if (!tt) throw new Error("tt");
    await t.db.insert(inventory).values({ ticketTypeId: tt.id, capacity: 10, reserved: 1 });
    expect(
      await t.db.transaction((tx) => deleteDraftEvent(tx, { orgId: org.id, eventId: reserved.id, actorId: actor })),
    ).toEqual({ ok: false, reason: "not_deletable" });
    expect(await getEvent(t.db, org.id, reserved.id)).not.toBeNull();

    const withReservation = await create(org.id, actor);
    await t.db.insert(reservations).values({
      eventId: withReservation.id,
      sessionId: "s1",
      items: [],
      expiresAt: new Date("2030-01-01T00:00:00Z"),
      status: "expired",
    });
    expect(
      await t.db.transaction((tx) =>
        deleteDraftEvent(tx, { orgId: org.id, eventId: withReservation.id, actorId: actor }),
      ),
    ).toEqual({ ok: false, reason: "not_deletable" });
    expect((await auditsFor(org.id)).filter((a) => a.action === "event.delete")).toHaveLength(0);
  });

  it("akce cizí organizace → not_found", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const { id } = await create(other.org.id, other.actor);
    expect(
      await t.db.transaction((tx) => deleteDraftEvent(tx, { orgId: org.id, eventId: id, actorId: actor })),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("listEvents", () => {
  it("záložky podle stavu a času, jen vlastní organizace, prodej z inventory", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const now = new Date("2030-06-01T00:00:00Z");
    const draft = await create(org.id, actor, { name: "Koncept" });
    const active = await create(org.id, actor, { name: "Aktivní" });
    const past = await create(org.id, actor, {
      name: "Proběhlá",
      startsAt: new Date("2030-01-01T18:00:00Z"),
      endsAt: new Date("2030-01-01T22:00:00Z"),
    });
    await t.db.update(events).set({ status: "published" }).where(eq(events.id, active.id));
    await t.db.update(events).set({ status: "published" }).where(eq(events.id, past.id));
    await create(other.org.id, other.actor, { name: "Cizí" });
    const [tt] = await t.db
      .insert(ticketTypes)
      .values({ eventId: active.id, organizationId: org.id, name: "A", totalCapacity: 50 })
      .returning();
    if (!tt) throw new Error("tt");
    await t.db.insert(inventory).values({ ticketTypeId: tt.id, capacity: 50, sold: 7 });

    expect((await listEvents(t.db, org.id, "drafts", now)).map((e) => e.id)).toEqual([draft.id]);
    const activeList = await listEvents(t.db, org.id, "active", now);
    expect(activeList.map((e) => e.id)).toEqual([active.id]);
    expect(activeList[0]).toMatchObject({ sold: 7, capacity: 50 });
    expect((await listEvents(t.db, org.id, "past", now)).map((e) => e.id)).toEqual([past.id]);
  });
});

describe("listEvents: místo", () => {
  it("vrací název a město místa, akce bez místa má null", async () => {
    const { org, actor } = await setup();
    const venue = await t.db.transaction((tx) =>
      upsertVenue(tx, {
        orgId: org.id,
        actorId: actor,
        venueId: null,
        input: { name: "Roxy", address: null, city: "Praha", capacity: null },
      }),
    );
    if (!venue.ok) throw new Error("venue");
    const withVenue = await create(org.id, actor, { name: "S místem", venueId: venue.id });
    const without = await create(org.id, actor, { name: "Bez místa" });
    const list = await listEvents(t.db, org.id, "drafts", new Date("2030-06-01T00:00:00Z"));
    expect(list.find((e) => e.id === withVenue.id)).toMatchObject({ venueName: "Roxy", venueCity: "Praha" });
    expect(list.find((e) => e.id === without.id)).toMatchObject({ venueName: null, venueCity: null });
  });
});

describe("venues", () => {
  it("vytvoření a úprava místa, cizí místo → not_found, audit na mutaci", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const created = await t.db.transaction((tx) =>
      upsertVenue(tx, {
        orgId: org.id,
        actorId: actor,
        venueId: null,
        input: { name: "Lucerna", address: "Vodičkova 36", city: "Praha", capacity: 2000 },
      }),
    );
    if (!created.ok) throw new Error("venue");
    const updated = await t.db.transaction((tx) =>
      upsertVenue(tx, {
        orgId: org.id,
        actorId: actor,
        venueId: created.id,
        input: { name: "Lucerna", address: "Vodičkova 36", city: "Praha 1", capacity: 2000 },
      }),
    );
    expect(updated).toEqual({ ok: true, id: created.id, changed: true });
    const foreign = await t.db.transaction((tx) =>
      upsertVenue(tx, {
        orgId: other.org.id,
        actorId: other.actor,
        venueId: created.id,
        input: { name: "X", address: null, city: null, capacity: null },
      }),
    );
    expect(foreign).toEqual({ ok: false, reason: "not_found" });
    const [row] = await t.db.select().from(venues).where(and(eq(venues.id, created.id)));
    expect(row?.city).toBe("Praha 1");
    expect((await listVenues(t.db, org.id)).map((v) => v.id)).toEqual([created.id]);
    expect(await listVenues(t.db, other.org.id)).toEqual([]);
    expect((await auditsFor(org.id)).map((a) => a.action)).toEqual(["venue.create", "venue.update"]);
  });
});

describe("setEventFeeOverride", () => {
  it("mění jen akci org ze slugu, audit při změně", async () => {
    const { org, actor } = await setup();
    const other = await setup();
    const { id } = await create(org.id, actor);
    expect(
      await t.db.transaction((tx) =>
        setEventFeeOverride(tx, { orgSlug: other.org.slug, eventId: id, actorId: actor, feeOverrideBps: 0 }),
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await t.db.transaction((tx) =>
        setEventFeeOverride(tx, { orgSlug: org.slug, eventId: id, actorId: actor, feeOverrideBps: 750 }),
      ),
    ).toEqual({ ok: true, changed: true });
    expect((await getEvent(t.db, org.id, id))?.feeOverrideBps).toBe(750);
    expect((await auditsFor(org.id)).filter((a) => a.action === "event.fee_override")).toHaveLength(1);
  });
});
