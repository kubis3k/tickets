import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { organizations, stripeEvents } from "@/lib/db/schema";
import { seedAppUser, seedOrg } from "@/test/db/fixtures";
import { createTestDb } from "@/test/db/pglite";
import { ensureConnectedAccount } from "@/lib/payments/connect";

/**
 * Route-level test Connect webhooku: reálná route + reálná PGlite DB. Gateway je buď produkční
 * (skutečné ověření podpisu přes `Stripe.webhooks.generateTestHeaderString`, bez sítě), nebo fake
 * (kvůli `accounts.retrieve`). Test pokrývá to, co unit test `handleConnectWebhook` nevidí:
 * syrové tělo, hlavičku a tvar odpovědi.
 */
const holder = vi.hoisted(() => ({ db: undefined as unknown, gateway: undefined as unknown }));

vi.mock("@/lib/db/client", () => ({ getDb: () => holder.db }));
vi.mock("@/lib/payments/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/payments/stripe")>();
  return {
    ...actual,
    createStripeGateway: (...args: Parameters<typeof actual.createStripeGateway>) =>
      holder.gateway ?? actual.createStripeGateway(...args),
  };
});

import { NextRequest } from "next/server";
import { createFakeStripeGateway, type FakeStripeGateway } from "@/lib/payments/stripe";
import { POST } from "./route";

const SECRET = "whsec_routetest123";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
  holder.db = t.db;
}, 60_000);

beforeEach(() => {
  holder.gateway = undefined;
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_routetest123");
  vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", SECRET);
});
afterEach(() => vi.unstubAllEnvs());

const payload = (id: string, account: string | null) =>
  JSON.stringify({
    id,
    object: "event",
    type: "account.updated",
    account,
    livemode: false,
    created: 1_800_000_000,
    data: { object: { id: account, object: "account", charges_enabled: true } },
  });

const post = (raw: string, headers: Record<string, string> = {}) =>
  POST(new NextRequest("http://localhost:3000/api/webhooks/stripe/connect", { method: "POST", body: raw, headers }));
const sign = (raw: string, secret = SECRET) => Stripe.webhooks.generateTestHeaderString({ payload: raw, secret });
const rows = (id: string) => t.db.select().from(stripeEvents).where(eq(stripeEvents.id, id));

async function orgWithAccount(email: string, gw: FakeStripeGateway) {
  const org = await seedOrg(t.db);
  const actor = await seedAppUser(t.db, email, { orgId: org.id, role: "owner" });
  const ensured = await ensureConnectedAccount(t.db, gw, org.id, actor);
  return { org, accountId: ensured!.accountId };
}
const getOrg = async (id: string) => (await t.db.select().from(organizations).where(eq(organizations.id, id)))[0]!;

describe("POST /api/webhooks/stripe/connect (produkční gateway, bez sítě)", () => {
  it("chybějící hlavička Stripe-Signature → 400 a tělo odpovědi bez detailu", async () => {
    const res = await post(payload("evt_route_nohdr", "acct_x"));
    expect(res.status).toBe(400);
    // jen obecný kód, žádný text výjimky, secret ani id účtu
    expect(await res.json()).toEqual({ error: "invalid_signature" });
    expect(await rows("evt_route_nohdr")).toHaveLength(0);
  });

  it("podpis cizím secretem nebo upravené tělo → 400, nic se nezapíše", async () => {
    const raw = payload("evt_route_bad", "acct_x");
    const wrongSecret = await post(raw, { "stripe-signature": sign(raw, "whsec_cizi") });
    expect(wrongSecret.status).toBe(400);
    const tampered = await post(raw.replace("acct_x", "acct_y"), { "stripe-signature": sign(raw) });
    expect(tampered.status).toBe(400);
    expect(await rows("evt_route_bad")).toHaveLength(0);
  });

  it("platný podpis, neznámý účet → 200 a nic se nezapíše (Stripe se nevolá, tedy žádná síť)", async () => {
    const raw = payload("evt_route_unknown", "acct_neexistuje");
    const res = await post(raw, { "stripe-signature": sign(raw) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(await rows("evt_route_unknown")).toHaveLength(0);
  });

  it("neplatné tělo (není JSON) s platným podpisem → 4xx/5xx, nikdy 200 se zápisem", async () => {
    const raw = "not json at all";
    const res = await post(raw, { "stripe-signature": sign(raw) });
    expect(res.status).not.toBe(200);
  });
});

describe("POST /api/webhooks/stripe/connect (fake gateway)", () => {
  it("platný podpis → stav jen té organizace, jejíž je event.account; druhá org beze změny", async () => {
    const gw = createFakeStripeGateway();
    holder.gateway = gw;
    const a = await orgWithAccount("route-a@x.test", gw);
    const b = await orgWithAccount("route-b@x.test", gw);
    gw.setAccount(a.accountId, {
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
      requirementsDue: [],
      disabledReason: null,
    });
    const raw = payload("evt_route_ok", a.accountId);
    const res = await post(raw, { "stripe-signature": gw.signPayload(raw) });
    expect(res.status).toBe(200);
    expect(await getOrg(a.org.id)).toMatchObject({ stripeChargesEnabled: true, stripePayoutsEnabled: true });
    expect(await getOrg(b.org.id)).toMatchObject({ stripeChargesEnabled: false, stripeSyncedAt: null });
    expect(gw.calls.retrieveAccount).toEqual([a.accountId]);
  });

  it("stejný event doručený 2× → druhé volání 200, ale jen jedno načtení stavu a jeden řádek", async () => {
    const gw = createFakeStripeGateway();
    holder.gateway = gw;
    const a = await orgWithAccount("route-dup@x.test", gw);
    const raw = payload("evt_route_dup", a.accountId);
    const headers = { "stripe-signature": gw.signPayload(raw) };
    expect((await post(raw, headers)).status).toBe(200);
    expect((await post(raw, headers)).status).toBe(200);
    expect(gw.calls.retrieveAccount).toHaveLength(1);
    expect(await rows("evt_route_dup")).toHaveLength(1);
  });

  it("chyba Stripe API při zpracování → 500 (Stripe zopakuje) a žádný řádek stripe_events", async () => {
    const setupGw = createFakeStripeGateway();
    const a = await orgWithAccount("route-500@x.test", setupGw);
    const broken = createFakeStripeGateway({ fail: { retrieve: new Error("Stripe down") } });
    holder.gateway = broken;
    const raw = payload("evt_route_500", a.accountId);
    const res = await post(raw, { "stripe-signature": broken.signPayload(raw) });
    expect(res.status).toBe(500);
    expect(await rows("evt_route_500")).toHaveLength(0);
  });
});
