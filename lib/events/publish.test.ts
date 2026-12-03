import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { acceptContracts, type ContractVersion } from "@/lib/contracts/acceptances";
import { auditLog, events, inventory, organizations } from "@/lib/db/schema";
import { seedEvent, seedOrgWithMember, seedTicketType, seedWave } from "@/test/db/event-fixtures";
import { createTestDb } from "@/test/db/pglite";
import {
  CHECKLIST_ORDER,
  publishChecklist,
  publishEvent,
  unpublishEvent,
  type ChecklistContracts,
  type ChecklistEvent,
  type ChecklistKey,
  type ChecklistOrg,
} from "./publish";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const NOW = new Date("2030-01-01T12:00:00Z");
const contracts: ContractVersion[] = [
  { document: "framework", versionLabel: "1", textSha256: "a".repeat(64) },
  { document: "dpa", versionLabel: "1", textSha256: "b".repeat(64) },
];
const acceptedAll: ChecklistContracts = {
  current: contracts,
  accepted: contracts.map((c) => ({ ...c, userId: "u", acceptedAt: NOW })),
};
const readyOrg: ChecklistOrg = {
  slug: "org",
  stripeChargesEnabled: true,
  legalName: "Org s.r.o.",
  ico: "12345678",
  street: "Ulice 1",
  city: "Praha",
  zip: "11000",
  invoicePrefix: "ORG",
};
const readyEvent: ChecklistEvent = {
  id: "ev-1",
  startsAt: new Date("2030-07-01T18:00:00Z"),
  endsAt: new Date("2030-07-01T23:00:00Z"),
  totalCapacity: 100,
  coverImage: "org/ev-1/a.jpg",
};
const types = [{ id: "tt-1", totalCapacity: 50 }];
const waves = [{ ticketTypeId: "tt-1" }];
const keys = (items: { key: ChecklistKey }[]) => items.map((i) => i.key);

describe("publishChecklist", () => {
  it("vše splněno → prázdný seznam", () => {
    expect(publishChecklist(readyEvent, readyOrg, types, waves, acceptedAll, NOW)).toEqual([]);
  });

  it.each<[ChecklistKey, () => Parameters<typeof publishChecklist>]>([
    ["stripe", () => [readyEvent, { ...readyOrg, stripeChargesEnabled: false }, types, waves, acceptedAll]],
    ["contracts", () => [readyEvent, readyOrg, types, waves, { current: contracts, accepted: [] }]],
    [
      "contracts",
      () => [readyEvent, readyOrg, types, waves, { current: contracts, accepted: acceptedAll.accepted.slice(0, 1) }],
    ],
    ["billing", () => [readyEvent, { ...readyOrg, legalName: null }, types, waves, acceptedAll]],
    ["billing", () => [readyEvent, { ...readyOrg, ico: "  " }, types, waves, acceptedAll]],
    ["billing", () => [readyEvent, { ...readyOrg, street: null }, types, waves, acceptedAll]],
    ["billing", () => [readyEvent, { ...readyOrg, invoicePrefix: null }, types, waves, acceptedAll]],
    ["ticket_types", () => [readyEvent, readyOrg, [], [], acceptedAll]],
    ["ticket_types", () => [readyEvent, readyOrg, types, [], acceptedAll]],
    ["ticket_types", () => [readyEvent, readyOrg, types, [{ ticketTypeId: "cizi" }], acceptedAll]],
    ["ends_at", () => [{ ...readyEvent, endsAt: null }, readyOrg, types, waves, acceptedAll]],
    ["starts_future", () => [{ ...readyEvent, startsAt: NOW }, readyOrg, types, waves, acceptedAll]],
    ["capacity", () => [readyEvent, readyOrg, [...types, { id: "tt-2", totalCapacity: 51 }], waves, acceptedAll]],
    ["cover", () => [{ ...readyEvent, coverImage: null }, readyOrg, types, waves, acceptedAll]],
  ])("chybí %s → položka v seznamu", (key, args) => {
    const [ev, org, tt, w, c] = args();
    const missing = publishChecklist(ev, org, tt, w, c, NOW);
    expect(keys(missing)).toEqual([key]);
    expect(missing[0]?.href).toMatch(/^\/admin\/org\//);
  });

  it("pořadí položek odpovídá CHECKLIST_ORDER", () => {
    const missing = publishChecklist(
      { ...readyEvent, endsAt: null, coverImage: null },
      { ...readyOrg, stripeChargesEnabled: false, legalName: null },
      [],
      [],
      { current: contracts, accepted: [] },
      NOW,
    );
    expect(keys(missing)).toEqual(CHECKLIST_ORDER.filter((k) => k !== "capacity" && k !== "starts_future"));
  });
});

/** Organizace a akce, které splní celý checklist; `breakIt` jednu podmínku rozbije. */
async function readySetup(breakIt?: ChecklistKey) {
  const { org, actor } = await seedOrgWithMember(t.db, "owner");
  await t.db
    .update(organizations)
    .set({
      stripeChargesEnabled: breakIt !== "stripe",
      legalName: breakIt === "billing" ? null : "Org s.r.o.",
      ico: "12345678",
      street: "Ulice 1",
      city: "Praha",
      zip: "11000",
      invoicePrefix: "ORG",
    })
    .where(eq(organizations.id, org.id));
  if (breakIt !== "contracts") {
    await t.db.transaction((tx) =>
      acceptContracts(tx, {
        orgId: org.id,
        userId: actor,
        current: contracts,
        confirmed: { framework: contracts[0]!.textSha256, dpa: contracts[1]!.textSha256 },
      }),
    );
  }
  const eventId = await seedEvent(t.db, org.id, 100);
  await t.db
    .update(events)
    .set({
      startsAt: breakIt === "starts_future" ? new Date("2029-12-31T00:00:00Z") : new Date("2030-07-01T18:00:00Z"),
      endsAt: breakIt === "ends_at" ? null : new Date("2030-07-01T23:00:00Z"),
      coverImage: breakIt === "cover" ? null : `${org.id}/x/a.jpg`,
      totalCapacity: breakIt === "capacity" ? 5 : 100,
    })
    .where(eq(events.id, eventId));
  const ttId = await seedTicketType(t.db, org.id, eventId, { capacity: 10 });
  if (breakIt !== "ticket_types") await seedWave(t.db, ttId);
  return { org, actor, eventId, ttId };
}

const publish = (orgId: string, eventId: string, actorId: string) =>
  t.db.transaction((tx) => publishEvent(tx, { orgId, eventId, actorId, contracts, now: NOW }));
const auditCount = async (orgId: string, action: string) =>
  (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, orgId))).filter((r) => r.action === action)
    .length;
const getEventRow = async (id: string) => (await t.db.select().from(events).where(eq(events.id, id)))[0]!;

describe("publishEvent (PGlite)", () => {
  it("splněný checklist → published, published_at/by, 1 audit s potvrzenými údaji", async () => {
    const { org, actor, eventId } = await readySetup();
    expect(await publish(org.id, eventId, actor)).toEqual({ ok: true });
    const ev = await getEventRow(eventId);
    expect(ev.status).toBe("published");
    expect(ev.publishedAt?.toISOString()).toBe(NOW.toISOString());
    expect(ev.publishedBy).toBe(actor);
    const [audit] = (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, org.id))).filter(
      (r) => r.action === "event.publish",
    );
    expect(audit?.diff).toMatchObject({
      status: { from: "draft", to: "published" },
      confirmedBilling: { legalName: "Org s.r.o.", ico: "12345678", invoicePrefix: "ORG" },
      confirmedVatRatesBps: [1200],
    });
  });

  it.each<ChecklistKey>(["stripe", "contracts", "billing", "ticket_types", "ends_at", "starts_future", "capacity", "cover"])(
    "chybí %s → zveřejnění odmítnuto, akce zůstává konceptem",
    async (key) => {
      const { org, actor, eventId } = await readySetup(key);
      const res = await publish(org.id, eventId, actor);
      expect(res.ok).toBe(false);
      expect(res).toMatchObject({ reason: "checklist" });
      if (!res.ok && res.reason === "checklist") expect(res.missing.map((m) => m.key)).toContain(key);
      expect((await getEventRow(eventId)).status).toBe("draft");
      expect(await auditCount(org.id, "event.publish")).toBe(0);
    },
  );

  it("souběžné dvojí zveřejnění → 1 úspěch, 1 audit řádek", async () => {
    const { org, actor, eventId } = await readySetup();
    const results = await Promise.all([publish(org.id, eventId, actor), publish(org.id, eventId, actor)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: "not_draft" });
    expect(await auditCount(org.id, "event.publish")).toBe(1);
  });

  it("akce cizí organizace → not_found", async () => {
    const a = await readySetup();
    const b = await readySetup();
    expect(await publish(b.org.id, a.eventId, b.actor)).toEqual({ ok: false, reason: "not_found" });
    expect((await getEventRow(a.eventId)).status).toBe("draft");
  });
});

describe("unpublishEvent (PGlite)", () => {
  const unpublish = (orgId: string, eventId: string, actorId: string) =>
    t.db.transaction((tx) => unpublishEvent(tx, { orgId, eventId, actorId }));

  it("bez prodeje → draft, published_at zůstává, 1 audit", async () => {
    const { org, actor, eventId } = await readySetup();
    await publish(org.id, eventId, actor);
    expect(await unpublish(org.id, eventId, actor)).toEqual({ ok: true });
    const ev = await getEventRow(eventId);
    expect(ev.status).toBe("draft");
    expect(ev.publishedAt).not.toBeNull();
    expect(await auditCount(org.id, "event.unpublish")).toBe(1);
  });

  it.each(["sold", "reserved"] as const)("%s > 0 → odmítnuto, akce zůstává zveřejněná", async (field) => {
    const { org, actor, eventId, ttId } = await readySetup();
    await publish(org.id, eventId, actor);
    await t.db.update(inventory).set({ [field]: 1 }).where(eq(inventory.ticketTypeId, ttId));
    expect(await unpublish(org.id, eventId, actor)).toEqual({ ok: false, reason: "has_sales" });
    expect((await getEventRow(eventId)).status).toBe("published");
    expect(await auditCount(org.id, "event.unpublish")).toBe(0);
  });

  it("koncept → not_published; cizí org → not_found", async () => {
    const a = await readySetup();
    const b = await readySetup();
    expect(await unpublish(a.org.id, a.eventId, a.actor)).toEqual({ ok: false, reason: "not_published" });
    await publish(a.org.id, a.eventId, a.actor);
    expect(await unpublish(b.org.id, a.eventId, b.actor)).toEqual({ ok: false, reason: "not_found" });
    const [row] = await t.db
      .select({ status: events.status })
      .from(events)
      .where(and(eq(events.id, a.eventId), eq(events.organizationId, a.org.id)));
    expect(row?.status).toBe("published");
  });
});
