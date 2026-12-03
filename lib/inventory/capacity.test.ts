import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, inventory, priceWaves, promoCodes, ticketTypes } from "@/lib/db/schema";
import { seedEvent, seedOrgWithMember, seedTicketType, seedWave, ticketTypeInput } from "@/test/db/event-fixtures";
import { createTestDb } from "@/test/db/pglite";
import {
  createTicketType,
  deleteTicketType,
  listTicketTypes,
  setTicketTypeCapacity,
  updateTicketType,
} from "./capacity";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const audits = async (orgId: string, action: string) =>
  (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, orgId))).filter((a) => a.action === action);

/** Invariant: inventory.capacity = ticket_types.total_capacity pro každou kategorii. */
async function expectCapacityInSync(): Promise<void> {
  const rows = await t.db
    .select({ tt: ticketTypes.totalCapacity, inv: inventory.capacity })
    .from(ticketTypes)
    .leftJoin(inventory, eq(inventory.ticketTypeId, ticketTypes.id));
  for (const r of rows) expect(r.inv).toBe(r.tt);
}

const create = (orgId: string, eventId: string, actorId: string, capacity = 10) =>
  t.db.transaction((tx) =>
    createTicketType(tx, { orgId, eventId, actorId, input: ticketTypeInput({ totalCapacity: capacity }) }),
  );

describe("createTicketType", () => {
  it("kategorie + inventory v jedné tx, sort roste, 1 audit řádek", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const a = await create(org.id, eventId, actor, 30);
    const b = await create(org.id, eventId, actor, 20);
    if (!a.ok || !b.ok) throw new Error("create");
    const list = await listTicketTypes(t.db, org.id, eventId);
    expect(list.map((x) => [x.id, x.sort, x.capacity])).toEqual([
      [a.id, 0, 30],
      [b.id, 1, 20],
    ]);
    expect(await audits(org.id, "ticket_type.create")).toHaveLength(2);
    await expectCapacityInSync();
  });

  it("20 souběžných × 10 na akci s kapacitou 100 → přesně 10 úspěšných", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const results = await Promise.all(Array.from({ length: 20 }, () => create(org.id, eventId, actor, 10)));
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === "exceeds_event_capacity")).toBe(true);
    const list = await listTicketTypes(t.db, org.id, eventId);
    expect(list).toHaveLength(10);
    expect(list.reduce((s, x) => s + x.totalCapacity, 0)).toBe(100);
    expect(await audits(org.id, "ticket_type.create")).toHaveLength(10);
    await expectCapacityInSync();
  });

  it("překročení kapacity akce → odmítnuto s počtem volných", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 15);
    await create(org.id, eventId, actor, 10);
    expect(await create(org.id, eventId, actor, 6)).toEqual({ ok: false, reason: "exceeds_event_capacity", available: 5 });
  });

  it("akce cizí organizace → not_found, nic nevzniklo", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const other = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, other.org.id, 100);
    expect(await create(org.id, eventId, actor)).toEqual({ ok: false, reason: "not_found" });
    expect(await listTicketTypes(t.db, other.org.id, eventId)).toEqual([]);
  });
});

describe("setTicketTypeCapacity / updateTicketType", () => {
  it("snížení pod sold + reserved → odmítnuto, data beze změny", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const ttId = await seedTicketType(t.db, org.id, eventId, { capacity: 10, sold: 4, reserved: 3 });
    const res = await t.db.transaction((tx) =>
      setTicketTypeCapacity(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, capacity: 6 }),
    );
    expect(res).toEqual({ ok: false, reason: "capacity_below_used", used: 7 });
    const [inv] = await t.db.select().from(inventory).where(eq(inventory.ticketTypeId, ttId));
    expect(inv).toMatchObject({ capacity: 10, sold: 4, reserved: 3 });
    expect(await audits(org.id, "ticket_type.update")).toHaveLength(0);
    await expectCapacityInSync();

    const ok = await t.db.transaction((tx) =>
      setTicketTypeCapacity(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, capacity: 7 }),
    );
    expect(ok).toEqual({ ok: true, changed: true });
    expect(await audits(org.id, "ticket_type.update")).toHaveLength(1);
    await expectCapacityInSync();
  });

  it("zvýšení nad kapacitu akce → odmítnuto; v rámci kapacity projde", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 20);
    const a = await create(org.id, eventId, actor, 10);
    await create(org.id, eventId, actor, 5);
    if (!a.ok) throw new Error("create");
    expect(
      await t.db.transaction((tx) =>
        setTicketTypeCapacity(tx, { orgId: org.id, ticketTypeId: a.id, actorId: actor, capacity: 16 }),
      ),
    ).toEqual({ ok: false, reason: "exceeds_event_capacity", available: 15 });
    expect(
      await t.db.transaction((tx) =>
        setTicketTypeCapacity(tx, { orgId: org.id, ticketTypeId: a.id, actorId: actor, capacity: 15 }),
      ),
    ).toEqual({ ok: true, changed: true });
    await expectCapacityInSync();
  });

  it("snížení pod kapacitu vlny → odmítnuto", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const ttId = await seedTicketType(t.db, org.id, eventId, { capacity: 10 });
    await seedWave(t.db, ttId, { capacity: 8 });
    expect(
      await t.db.transaction((tx) =>
        setTicketTypeCapacity(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, capacity: 7 }),
      ),
    ).toEqual({ ok: false, reason: "capacity_below_wave", wave: 8 });
  });

  it("změna DPH po rezervaci → odmítnuto; bez prodeje projde", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const locked = await seedTicketType(t.db, org.id, eventId, { capacity: 10, reserved: 1 });
    const free = await seedTicketType(t.db, org.id, eventId, { capacity: 10 });
    const input = ticketTypeInput({ name: "Kategorie", vatRateBps: 2100 });
    expect(
      await t.db.transaction((tx) => updateTicketType(tx, { orgId: org.id, ticketTypeId: locked, actorId: actor, input })),
    ).toEqual({ ok: false, reason: "vat_locked" });
    expect(
      await t.db.transaction((tx) => updateTicketType(tx, { orgId: org.id, ticketTypeId: free, actorId: actor, input })),
    ).toEqual({ ok: true, changed: true });
    // po rezervaci jde měnit název (DPH stejná)
    expect(
      await t.db.transaction((tx) =>
        updateTicketType(tx, {
          orgId: org.id,
          ticketTypeId: locked,
          actorId: actor,
          input: ticketTypeInput({ name: "Nový", vatRateBps: 1200 }),
        }),
      ),
    ).toEqual({ ok: true, changed: true });
  });

  it("kategorie cizí organizace → not_found", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const other = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, other.org.id, 100);
    const ttId = await seedTicketType(t.db, other.org.id, eventId);
    expect(
      await t.db.transaction((tx) =>
        updateTicketType(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor, input: ticketTypeInput({ name: "X" }) }),
      ),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("deleteTicketType", () => {
  it("bez prodeje → smazáno i s inventory, odebráno z promo, 1 audit řádek", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const a = await seedTicketType(t.db, org.id, eventId);
    const b = await seedTicketType(t.db, org.id, eventId);
    const [promo] = await t.db
      .insert(promoCodes)
      .values({ eventId, organizationId: org.id, code: "LETO", type: "percent", value: 1000, ticketTypeIds: [a, b] })
      .returning();
    const res = await t.db.transaction((tx) => deleteTicketType(tx, { orgId: org.id, ticketTypeId: a, actorId: actor }));
    expect(res).toEqual({ ok: true });
    expect(await t.db.select().from(inventory).where(eq(inventory.ticketTypeId, a))).toEqual([]);
    const [after] = await t.db.select().from(promoCodes).where(eq(promoCodes.id, promo?.id ?? ""));
    expect(after?.ticketTypeIds).toEqual([b]);
    expect(await audits(org.id, "ticket_type.delete")).toHaveLength(1);
  });

  it("s rezervací nebo prodejem ve vlně → in_use, nic nesmazáno", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const reserved = await seedTicketType(t.db, org.id, eventId, { reserved: 2 });
    expect(
      await t.db.transaction((tx) => deleteTicketType(tx, { orgId: org.id, ticketTypeId: reserved, actorId: actor })),
    ).toEqual({ ok: false, reason: "in_use" });
    expect(await t.db.select().from(ticketTypes).where(eq(ticketTypes.id, reserved))).toHaveLength(1);

    const waveSold = await seedTicketType(t.db, org.id, eventId);
    await seedWave(t.db, waveSold, { soldCount: 1 });
    expect(
      await t.db.transaction((tx) => deleteTicketType(tx, { orgId: org.id, ticketTypeId: waveSold, actorId: actor })),
    ).toEqual({ ok: false, reason: "in_use" });
    expect(await t.db.select().from(priceWaves).where(eq(priceWaves.ticketTypeId, waveSold))).toHaveLength(1);
    expect(await audits(org.id, "ticket_type.delete")).toHaveLength(0);
  });

  it("promo kód s duplicitou [id,id] → promo_exclusive", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const a = await seedTicketType(t.db, org.id, eventId);
    await t.db
      .insert(promoCodes)
      .values({ eventId, organizationId: org.id, code: "DUP-A", type: "percent", value: 1000, ticketTypeIds: [a, a] });
    expect(
      await t.db.transaction((tx) => deleteTicketType(tx, { orgId: org.id, ticketTypeId: a, actorId: actor })),
    ).toEqual({ ok: false, reason: "promo_exclusive" });
  });

  it("jediná kategorie promo kódu → promo_exclusive (kód se nerozšíří na celou akci)", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id, 100);
    const a = await seedTicketType(t.db, org.id, eventId);
    await t.db
      .insert(promoCodes)
      .values({ eventId, organizationId: org.id, code: "JEN-A", type: "percent", value: 1000, ticketTypeIds: [a] });
    expect(
      await t.db.transaction((tx) => deleteTicketType(tx, { orgId: org.id, ticketTypeId: a, actorId: actor })),
    ).toEqual({ ok: false, reason: "promo_exclusive" });
  });

  it("kategorie cizí organizace → not_found", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const other = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, other.org.id, 100);
    const ttId = await seedTicketType(t.db, other.org.id, eventId);
    expect(
      await t.db.transaction((tx) => deleteTicketType(tx, { orgId: org.id, ticketTypeId: ttId, actorId: actor })),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});
