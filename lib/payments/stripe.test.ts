import { readFileSync } from "node:fs";
import { join } from "node:path";
import Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnvValidationError } from "@/lib/config/env";
import {
  DEFAULT_GATEWAY_OPTIONS,
  FAKE_WEBHOOK_SECRET,
  WEBHOOK_GATEWAY_OPTIONS,
  STRIPE_API_VERSION,
  StripeSignatureError,
  createFakeStripeGateway,
  createStripeGateway,
  expressAccountParams,
  stripeClientConfig,
  toAccountSnapshot,
} from "./stripe";

const payload = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: "evt_test_1",
    object: "event",
    type: "account.updated",
    account: "acct_123",
    livemode: false,
    created: 1_800_000_000,
    data: { object: { id: "acct_123", object: "account" } },
    ...over,
  });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Stripe SDK a verze API", () => {
  it("STRIPE_API_VERSION odpovídá nainstalovanému SDK", () => {
    expect(STRIPE_API_VERSION).toBe(Stripe.API_VERSION);
  });

  it("stripe je v package.json pevně (bez ^ / ~)", () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies.stripe).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("stripeClientConfig", () => {
  it("webhook: timeout ≤ 5 s a bez retry; admin: delší timeout s retry; vždy pevná apiVersion", () => {
    const wh = stripeClientConfig(WEBHOOK_GATEWAY_OPTIONS);
    expect(wh.timeout).toBeLessThanOrEqual(5_000);
    expect(wh.maxNetworkRetries).toBe(0);
    expect(wh.apiVersion).toBe(STRIPE_API_VERSION);
    const admin = stripeClientConfig(DEFAULT_GATEWAY_OPTIONS);
    expect(admin).toMatchObject({ timeout: 20_000, maxNetworkRetries: 2, apiVersion: STRIPE_API_VERSION });
  });

  it("webhook route používá WEBHOOK_GATEWAY_OPTIONS", () => {
    const src = readFileSync(join(process.cwd(), "app/api/webhooks/stripe/connect/route.ts"), "utf8");
    expect(src).toContain("createStripeGateway(WEBHOOK_GATEWAY_OPTIONS)");
  });
});

describe("expressAccountParams (R2)", () => {
  it("Express, CZ, card_payments + transfers, ruční payouty, metadata organizace", () => {
    expect(expressAccountParams("org-1")).toEqual({
      type: "express",
      country: "CZ",
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      settings: { payouts: { schedule: { interval: "manual" } } },
      metadata: { organization_id: "org-1" },
    });
  });
});

describe("toAccountSnapshot", () => {
  it("převezme jen stav a kódy polí, nic dalšího ze Stripe", () => {
    const account = {
      id: "acct_1",
      object: "account",
      charges_enabled: true,
      payouts_enabled: false,
      details_submitted: true,
      email: "osobni@udaj.cz",
      individual: { first_name: "Jan" },
      requirements: { currently_due: ["external_account"], disabled_reason: "requirements.pending_verification" },
    } as unknown as Stripe.Account;
    expect(toAccountSnapshot(account)).toEqual({
      id: "acct_1",
      chargesEnabled: true,
      payoutsEnabled: false,
      detailsSubmitted: true,
      requirementsDue: ["external_account"],
      disabledReason: "requirements.pending_verification",
    });
  });

  it("chybějící requirements → prázdný seznam a null", () => {
    const account = { id: "acct_2", object: "account" } as unknown as Stripe.Account;
    expect(toAccountSnapshot(account)).toMatchObject({
      chargesEnabled: false,
      requirementsDue: [],
      disabledReason: null,
    });
  });
});

describe("createStripeGateway (produkční, bez sítě)", () => {
  it("bez klíčů vyhodí EnvValidationError jen s názvy proměnných", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", "");
    expect(() => createStripeGateway()).toThrow(EnvValidationError);
  });

  it("live klíč odmítne, hlášení neobsahuje hodnotu", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_SECRETVALUE1");
    vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", "whsec_abc");
    try {
      createStripeGateway();
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      expect((e as Error).message).not.toContain("SECRETVALUE");
    }
  });

  it("constructEvent ověří podpis Connect webhooku lokálně", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_123abc");
    vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", "whsec_realtest");
    const gw = createStripeGateway();
    const body = payload();
    const header = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_realtest" });
    expect(gw.constructEvent(body, header)).toEqual({
      id: "evt_test_1",
      type: "account.updated",
      account: "acct_123",
      livemode: false,
      created: new Date(1_800_000_000_000),
    });
    const wrong = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_other" });
    expect(() => gw.constructEvent(body, wrong)).toThrow(StripeSignatureError);
    expect(() => gw.constructEvent(body, null)).toThrow(StripeSignatureError);
  });
});

describe("createFakeStripeGateway", () => {
  it("stejný idempotency key → stejný účet, jiný key → nový účet", async () => {
    const gw = createFakeStripeGateway();
    const a = await gw.createExpressAccount({ organizationId: "o1", idempotencyKey: "connect-account:o1" });
    const b = await gw.createExpressAccount({ organizationId: "o1", idempotencyKey: "connect-account:o1" });
    const c = await gw.createExpressAccount({ organizationId: "o2", idempotencyKey: "connect-account:o2" });
    expect(b.id).toBe(a.id);
    expect(c.id).not.toBe(a.id);
    expect(gw.calls.createExpressAccount.map((x) => x.idempotencyKey)).toEqual([
      "connect-account:o1",
      "connect-account:o1",
      "connect-account:o2",
    ]);
    expect(a).toMatchObject({ chargesEnabled: false, detailsSubmitted: false });
  });

  it("setAccount změní stav vrácený retrieveAccount; vrací kopii", async () => {
    const gw = createFakeStripeGateway();
    const { id } = await gw.createExpressAccount({ organizationId: "o1", idempotencyKey: "k" });
    gw.setAccount(id, { chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true, requirementsDue: [], disabledReason: null });
    const snap = await gw.retrieveAccount(id);
    expect(snap).toEqual({
      id, chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true, requirementsDue: [], disabledReason: null,
    });
    snap.requirementsDue.push("x");
    expect((await gw.retrieveAccount(id)).requirementsDue).toEqual([]);
    await expect(gw.retrieveAccount("acct_neexistuje")).rejects.toThrow();
  });

  it("createAccountLink zaznamená URL a odmítne neznámý účet", async () => {
    const gw = createFakeStripeGateway();
    const { id } = await gw.createExpressAccount({ organizationId: "o1", idempotencyKey: "k" });
    const input = { accountId: id, refreshUrl: "https://app.test/r", returnUrl: "https://app.test/ok" };
    const link = await gw.createAccountLink(input);
    expect(link.url).toContain(id);
    expect(link.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(gw.calls.createAccountLink).toEqual([input]);
    await expect(gw.createAccountLink({ ...input, accountId: "acct_x" })).rejects.toThrow();
  });

  it("simulace chyby Stripe", async () => {
    const gw = createFakeStripeGateway({ fail: { create: new Error("Stripe down") } });
    await expect(gw.createExpressAccount({ organizationId: "o", idempotencyKey: "k" })).rejects.toThrow("Stripe down");
  });

  it("constructEvent: platný podpis projde, cizí secret / změněné tělo / chybějící hlavička ne", () => {
    const gw = createFakeStripeGateway();
    const body = payload({ account: undefined });
    const ok = gw.constructEvent(body, gw.signPayload(body));
    expect(ok).toMatchObject({ id: "evt_test_1", account: null });
    expect(() => gw.constructEvent(body, gw.signPayload(body, "whsec_jiny"))).toThrow(StripeSignatureError);
    expect(() => gw.constructEvent(payload({ id: "evt_jiny" }), gw.signPayload(body))).toThrow(StripeSignatureError);
    expect(() => gw.constructEvent(body, null)).toThrow(StripeSignatureError);
    expect(() => gw.constructEvent(body, "t=1,v1=deadbeef")).toThrow(StripeSignatureError);
    expect(FAKE_WEBHOOK_SECRET).toMatch(/^whsec_/);
  });
});
