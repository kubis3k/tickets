import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, promoCodes } from "@/lib/db/schema";
import type { PromoCodeFormInput } from "@/lib/validation/promo-codes";
import { seedEvent, seedOrgWithMember, seedTicketType } from "@/test/db/event-fixtures";
import { createTestDb } from "@/test/db/pglite";
import { createPromo, deletePromo, endPromo, listPromos, updatePromo } from "./service";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const promo = (over: Partial<PromoCodeFormInput> = {}): PromoCodeFormInput => ({
  code: "LETO",
  type: "percent",
  value: 1000,
  maxUses: null,
  validFrom: null,
  validTo: null,
  ticketTypeIds: [],
  ...over,
});

const audits = async (orgId: string, action: string) =>
  (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, orgId))).filter((a) => a.action === action);

async function setup() {
  const { org, actor } = await seedOrgWithMember(t.db);
  const eventId = await seedEvent(t.db, org.id);
  return { org, actor, eventId };
}

const create = (orgId: string, eventId: string, actorId: string, input: PromoCodeFormInput) =>
  t.db.transaction((tx) => createPromo(tx, { orgId, eventId, actorId, input }));

const getPromo = async (id: string) => (await t.db.select().from(promoCodes).where(eq(promoCodes.id, id)))[0];

describe("createPromo", () => {
  it("abc a ABC ve stejné akci → druhý odmítnut; ve dvou akcích povoleno", async () => {
    const { org, actor, eventId } = await setup();
    const second = await seedEvent(t.db, org.id);
    const a = await create(org.id, eventId, actor, promo({ code: "abc" }));
    expect(a.ok).toBe(true);
    expect(await create(org.id, eventId, actor, promo({ code: "ABC" }))).toEqual({
      ok: false,
      reason: "duplicate_code",
      code: "ABC",
    });
    expect((await create(org.id, second, actor, promo({ code: "ABC" }))).ok).toBe(true);
    if (!a.ok) throw new Error("a");
    expect((await getPromo(a.id))?.code).toBe("ABC");
    expect(await audits(org.id, "promo_code.create")).toHaveLength(2);
  });

  it("kategorie z jiné akce → odmítnuto; z vlastní akce projde", async () => {
    const { org, actor, eventId } = await setup();
    const otherEvent = await seedEvent(t.db, org.id);
    const own = await seedTicketType(t.db, org.id, eventId);
    const foreign = await seedTicketType(t.db, org.id, otherEvent);
    expect(await create(org.id, eventId, actor, promo({ ticketTypeIds: [own, foreign] }))).toEqual({
      ok: false,
      reason: "invalid_ticket_types",
    });
    const ok = await create(org.id, eventId, actor, promo({ ticketTypeIds: [own] }));
    expect(ok.ok).toBe(true);
    expect(await listPromos(t.db, org.id, eventId)).toHaveLength(1);
  });

  it("akce cizí organizace → not_found", async () => {
    const { eventId } = await setup();
    const other = await seedOrgWithMember(t.db);
    expect(await create(other.org.id, eventId, other.actor, promo())).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("updatePromo", () => {
  it("snížení max_uses pod used_count → odmítnuto atomicky, data beze změny", async () => {
    const { org, actor, eventId } = await setup();
    const created = await create(org.id, eventId, actor, promo({ maxUses: 10 }));
    if (!created.ok) throw new Error("create");
    await t.db.update(promoCodes).set({ usedCount: 5 }).where(eq(promoCodes.id, created.id));
    const res = await t.db.transaction((tx) =>
      updatePromo(tx, { orgId: org.id, promoId: created.id, actorId: actor, input: promo({ maxUses: 4 }) }),
    );
    expect(res).toEqual({ ok: false, reason: "max_uses_below_used", used: 5 });
    expect((await getPromo(created.id))?.maxUses).toBe(10);
    expect(
      await t.db.transaction((tx) =>
        updatePromo(tx, { orgId: org.id, promoId: created.id, actorId: actor, input: promo({ maxUses: 5 }) }),
      ),
    ).toEqual({ ok: true, changed: true });
    expect(await audits(org.id, "promo_code.update")).toHaveLength(1);
  });

  it("přejmenování na existující kód (jinak velkými písmeny) → duplicate_code", async () => {
    const { org, actor, eventId } = await setup();
    await create(org.id, eventId, actor, promo({ code: "JARO" }));
    const b = await create(org.id, eventId, actor, promo({ code: "LETO" }));
    if (!b.ok) throw new Error("b");
    expect(
      await t.db.transaction((tx) =>
        updatePromo(tx, { orgId: org.id, promoId: b.id, actorId: actor, input: promo({ code: "jaro" }) }),
      ),
    ).toEqual({ ok: false, reason: "duplicate_code", code: "JARO" });
  });

  it("beze změny → changed false; kategorie z jiné akce → odmítnuto; cizí org → not_found", async () => {
    const { org, actor, eventId } = await setup();
    const created = await create(org.id, eventId, actor, promo());
    if (!created.ok) throw new Error("create");
    expect(
      await t.db.transaction((tx) => updatePromo(tx, { orgId: org.id, promoId: created.id, actorId: actor, input: promo() })),
    ).toEqual({ ok: true, changed: false });

    const otherEvent = await seedEvent(t.db, org.id);
    const foreignTt = await seedTicketType(t.db, org.id, otherEvent);
    expect(
      await t.db.transaction((tx) =>
        updatePromo(tx, { orgId: org.id, promoId: created.id, actorId: actor, input: promo({ ticketTypeIds: [foreignTt] }) }),
      ),
    ).toEqual({ ok: false, reason: "invalid_ticket_types" });

    const other = await seedOrgWithMember(t.db);
    expect(
      await t.db.transaction((tx) =>
        updatePromo(tx, { orgId: other.org.id, promoId: created.id, actorId: other.actor, input: promo({ value: 9000 }) }),
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect((await getPromo(created.id))?.value).toBe(1000);
  });
});

describe("deletePromo / endPromo", () => {
  it("nepoužitý kód se smaže; použitý ne (in_use) a jde jen ukončit", async () => {
    const { org, actor, eventId } = await setup();
    const unused = await create(org.id, eventId, actor, promo({ code: "NEPOUZITY" }));
    const used = await create(org.id, eventId, actor, promo({ code: "POUZITY" }));
    if (!unused.ok || !used.ok) throw new Error("create");
    await t.db.update(promoCodes).set({ usedCount: 1 }).where(eq(promoCodes.id, used.id));

    expect(await t.db.transaction((tx) => deletePromo(tx, { orgId: org.id, promoId: unused.id, actorId: actor }))).toEqual({
      ok: true,
    });
    expect(await t.db.transaction((tx) => deletePromo(tx, { orgId: org.id, promoId: used.id, actorId: actor }))).toEqual({
      ok: false,
      reason: "in_use",
    });
    expect(await getPromo(used.id)).toBeDefined();

    expect(await t.db.transaction((tx) => endPromo(tx, { orgId: org.id, promoId: used.id, actorId: actor }))).toEqual({
      ok: true,
      changed: true,
    });
    expect((await getPromo(used.id))?.validTo).toBeInstanceOf(Date);
    expect(await t.db.transaction((tx) => endPromo(tx, { orgId: org.id, promoId: used.id, actorId: actor }))).toEqual({
      ok: true,
      changed: false,
    });
    expect(await audits(org.id, "promo_code.delete")).toHaveLength(1);
    expect(await audits(org.id, "promo_code.end")).toHaveLength(1);
  });

  it("kód cizí organizace → not_found", async () => {
    const { org, actor, eventId } = await setup();
    const created = await create(org.id, eventId, actor, promo());
    if (!created.ok) throw new Error("create");
    const other = await seedOrgWithMember(t.db);
    expect(
      await t.db.transaction((tx) => deletePromo(tx, { orgId: other.org.id, promoId: created.id, actorId: other.actor })),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await t.db.transaction((tx) => endPromo(tx, { orgId: other.org.id, promoId: created.id, actorId: other.actor })),
    ).toEqual({ ok: false, reason: "not_found" });
  });
});
