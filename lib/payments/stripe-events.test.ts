import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, organizations, stripeEvents } from "@/lib/db/schema";
import { seedAppUser, seedOrg } from "@/test/db/fixtures";
import { createTestDb } from "@/test/db/pglite";
import { ensureConnectedAccount } from "./connect";
import { createFakeStripeGateway } from "./stripe";
import { handleConnectWebhook } from "./stripe-events";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const body = (id: string, account: string | null, over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id,
    object: "event",
    type: "account.updated",
    account,
    livemode: false,
    created: 1_800_000_000,
    data: { object: { id: account, object: "account", charges_enabled: false } },
    ...over,
  });

async function setup(email: string) {
  const org = await seedOrg(t.db);
  const actor = await seedAppUser(t.db, email, { orgId: org.id, role: "owner" });
  const gw = createFakeStripeGateway();
  const ensured = await ensureConnectedAccount(t.db, gw, org.id, actor);
  const accountId = ensured!.accountId;
  return { org, gw, accountId };
}
const getOrg = async (id: string) => {
  const [row] = await t.db.select().from(organizations).where(eq(organizations.id, id));
  return row!;
};
const eventRows = (id: string) => t.db.select().from(stripeEvents).where(eq(stripeEvents.id, id));

describe("handleConnectWebhook", () => {
  it("platný podpis → stav org z accounts.retrieve (ne z payloadu), event označen jako zpracovaný", async () => {
    const { org, gw, accountId } = await setup("wh1@x.test");
    gw.setAccount(accountId, {
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
      requirementsDue: [],
      disabledReason: null,
    });
    // payload tvrdí charges_enabled=false; platí stav ze Stripe API
    const raw = body("evt_ok_1", accountId);
    const res = await handleConnectWebhook(t.db, gw, raw, gw.signPayload(raw));
    expect(res).toEqual({ status: 200, result: "processed" });
    expect(await getOrg(org.id)).toMatchObject({ stripeChargesEnabled: true, stripePayoutsEnabled: true });
    const [row] = await eventRows("evt_ok_1");
    expect(row).toMatchObject({ type: "account.updated", accountId });
    expect(row?.processedAt).not.toBeNull();
    const audit = (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, org.id))).filter(
      (r) => r.action === "stripe.account_sync",
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.actorId).toBeNull();
  });

  it("stejné event.id dvakrát → jedno zpracování", async () => {
    const { gw, accountId } = await setup("wh2@x.test");
    const raw = body("evt_dup_1", accountId);
    const sig = gw.signPayload(raw);
    const first = await handleConnectWebhook(t.db, gw, raw, sig);
    const second = await handleConnectWebhook(t.db, gw, raw, sig);
    expect(first.result).toBe("processed");
    expect(second).toEqual({ status: 200, result: "duplicate" });
    expect(gw.calls.retrieveAccount).toHaveLength(1);
    expect(await eventRows("evt_dup_1")).toHaveLength(1);
  });

  it("souběžné doručení téhož event.id → jedno zpracování, 1 řádek, nejvýš 1 audit", async () => {
    const { org, gw, accountId } = await setup("wh3@x.test");
    gw.setAccount(accountId, { chargesEnabled: true });
    const raw = body("evt_race_1", accountId);
    const sig = gw.signPayload(raw);
    const results = await Promise.all([
      handleConnectWebhook(t.db, gw, raw, sig),
      handleConnectWebhook(t.db, gw, raw, sig),
    ]);
    expect(results.map((r) => r.result).sort()).toEqual(["duplicate", "processed"]);
    // retrieve běží mimo tx před claimem, takže souběžná duplicita smí Stripe zavolat 2×
    expect(gw.calls.retrieveAccount.length).toBeLessThanOrEqual(2);
    expect(await eventRows("evt_race_1")).toHaveLength(1);
    const audit = (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, org.id))).filter(
      (r) => r.action === "stripe.account_sync",
    );
    expect(audit).toHaveLength(1);
  });

  it("accounts.retrieve neběží uvnitř transakce", async () => {
    const { gw, accountId } = await setup("wh9@x.test");
    let inTx = false;
    const db = new Proxy(t.db, {
      get(target, prop) {
        if (prop === "transaction") {
          return async (fn: Parameters<typeof target.transaction>[0]) => {
            inTx = true;
            try {
              return await target.transaction(fn);
            } finally {
              inTx = false;
            }
          };
        }
        const value: unknown = Reflect.get(target, prop);
        return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
      },
    });
    const seen: boolean[] = [];
    const spy = { ...gw, retrieveAccount: (id: string) => (seen.push(inTx), gw.retrieveAccount(id)) };
    const raw = body("evt_notx_1", accountId);
    expect(await handleConnectWebhook(db, spy, raw, gw.signPayload(raw))).toEqual({ status: 200, result: "processed" });
    expect(seen).toEqual([false]);
  });

  it("špatný podpis, cizí secret i chybějící hlavička → 400 a nic nezapsáno", async () => {
    const { org, gw, accountId } = await setup("wh4@x.test");
    const raw = body("evt_bad_1", accountId);
    const wrong = gw.signPayload(raw, "whsec_jiny_secret");
    const tampered = gw.signPayload(raw).replace(/v1=[0-9a-f]+/, "v1=deadbeef");
    for (const sig of [wrong, tampered, null, ""]) {
      expect(await handleConnectWebhook(t.db, gw, raw, sig)).toEqual({
        status: 400,
        result: "invalid_signature",
      });
    }
    // podepsané jiné tělo, než bylo doručeno
    const other = gw.signPayload(body("evt_bad_1", accountId, { livemode: true }));
    expect((await handleConnectWebhook(t.db, gw, raw, other)).status).toBe(400);
    expect(await eventRows("evt_bad_1")).toHaveLength(0);
    expect(gw.calls.retrieveAccount).toHaveLength(0);
    expect((await getOrg(org.id)).stripeSyncedAt).toBeNull();
  });

  it("výjimka při zpracování → 500 a žádný řádek stripe_events (Stripe zopakuje)", async () => {
    const { org, accountId } = await setup("wh5@x.test");
    const broken = createFakeStripeGateway({ fail: { retrieve: new Error("Stripe down") } });
    const raw = body("evt_fail_1", accountId);
    const res = await handleConnectWebhook(t.db, broken, raw, broken.signPayload(raw));
    expect(res).toEqual({ status: 500, result: "error" });
    expect(await eventRows("evt_fail_1")).toHaveLength(0);
    expect((await getOrg(org.id)).stripeSyncedAt).toBeNull();
  });

  it("po selhání jde stejná událost při opakování zpracovat", async () => {
    const { org, gw, accountId } = await setup("wh6@x.test");
    const raw = body("evt_retry_1", accountId);
    const broken = createFakeStripeGateway({ fail: { retrieve: new Error("x") } });
    expect((await handleConnectWebhook(t.db, broken, raw, broken.signPayload(raw))).status).toBe(500);
    expect(await handleConnectWebhook(t.db, gw, raw, gw.signPayload(raw))).toEqual({
      status: 200,
      result: "processed",
    });
    expect((await getOrg(org.id)).stripeSyncedAt).not.toBeNull();
  });

  it("neznámý účet → 200 bez zápisu do stripe_events, Stripe se nevolá; po uložení účtu jde zpracovat", async () => {
    const { gw } = await setup("wh7@x.test");
    const raw = body("evt_unknown_1", "acct_neznamy");
    expect(await handleConnectWebhook(t.db, gw, raw, gw.signPayload(raw))).toEqual({
      status: 200,
      result: "unknown_account",
    });
    expect(await eventRows("evt_unknown_1")).toHaveLength(0);
    expect(gw.calls.retrieveAccount).toHaveLength(0);

    // stejná událost po commitnutí stripe_account_id (simulace pořadí webhook → zápis účtu)
    const late = await setup("wh7b@x.test");
    const raw2 = body("evt_unknown_2", late.accountId);
    await t.db.update(organizations).set({ stripeAccountId: null }).where(eq(organizations.id, late.org.id));
    expect((await handleConnectWebhook(t.db, late.gw, raw2, late.gw.signPayload(raw2))).result).toBe("unknown_account");
    await t.db.update(organizations).set({ stripeAccountId: late.accountId }).where(eq(organizations.id, late.org.id));
    expect((await handleConnectWebhook(t.db, late.gw, raw2, late.gw.signPayload(raw2))).result).toBe("processed");
  });

  it("jiný typ události nebo live událost → 200 bez zápisu", async () => {
    const { gw, accountId } = await setup("wh8@x.test");
    const other = body("evt_other_1", accountId, { type: "payment_intent.succeeded" });
    expect(await handleConnectWebhook(t.db, gw, other, gw.signPayload(other))).toEqual({
      status: 200,
      result: "ignored",
    });
    const live = body("evt_live_1", accountId, { livemode: true });
    expect(await handleConnectWebhook(t.db, gw, live, gw.signPayload(live))).toEqual({
      status: 200,
      result: "ignored",
    });
    expect(await eventRows("evt_other_1")).toHaveLength(0);
    expect(await eventRows("evt_live_1")).toHaveLength(0);
    expect(gw.calls.retrieveAccount).toHaveLength(0);
  });
});
