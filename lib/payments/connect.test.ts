import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, organizations } from "@/lib/db/schema";
import { seedAppUser, seedOrg } from "@/test/db/fixtures";
import { createTestDb } from "@/test/db/pglite";
import {
  accountUiState,
  connectIdempotencyKey,
  createOnboardingLink,
  ensureConnectedAccount,
  onboardingUrls,
  syncAccountStatus,
  type OrgStripeState,
} from "./connect";
import { createFakeStripeGateway } from "./stripe";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const getOrg = async (id: string) => {
  const [row] = await t.db.select().from(organizations).where(eq(organizations.id, id));
  if (!row) throw new Error("org missing");
  return row;
};
const audits = (orgId: string, action: string) =>
  t.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.organizationId, orgId))
    .then((rows) => rows.filter((r) => r.action === action));

const base: OrgStripeState = {
  stripeAccountId: "acct_1",
  stripeChargesEnabled: false,
  stripePayoutsEnabled: false,
  stripeDetailsSubmitted: false,
  stripeRequirementsDue: [],
  stripeDisabledReason: null,
};

describe("accountUiState", () => {
  it.each<[string, Partial<OrgStripeState>, string]>([
    ["bez účtu", { stripeAccountId: null }, "none"],
    ["formulář nedokončen", { stripeDisabledReason: "requirements.past_due" }, "incomplete"],
    [
      "odesláno, ověřuje se",
      { stripeDetailsSubmitted: true, stripeDisabledReason: "requirements.pending_verification" },
      "pending",
    ],
    ["odesláno bez důvodu a bez chybějících údajů", { stripeDetailsSubmitted: true }, "pending"],
    [
      "platby ano, výplaty ne, nic nechybí",
      { stripeDetailsSubmitted: true, stripeChargesEnabled: true },
      "pending",
    ],
    [
      "aktivní",
      { stripeDetailsSubmitted: true, stripeChargesEnabled: true, stripePayoutsEnabled: true },
      "active",
    ],
    [
      "chybí údaje",
      { stripeDetailsSubmitted: true, stripeRequirementsDue: ["external_account"] },
      "restricted",
    ],
    [
      "omezený po aktivaci",
      {
        stripeDetailsSubmitted: true,
        stripeChargesEnabled: true,
        stripePayoutsEnabled: true,
        stripeDisabledReason: "rejected.fraud",
      },
      "restricted",
    ],
  ])("%s", (_name, over, expected) => {
    expect(accountUiState({ ...base, ...over })).toBe(expected);
  });
});

describe("onboardingUrls / createOnboardingLink", () => {
  it("URL se skládají z appUrl", () => {
    expect(onboardingUrls("https://livedrop.example", "moje-org")).toEqual({
      refreshUrl: "https://livedrop.example/admin/moje-org/settings/payments/refresh",
      returnUrl: "https://livedrop.example/admin/moje-org/settings/payments?stripe=return",
    });
  });

  it("předá účet a obě URL gateway a vrátí odkaz", async () => {
    const gw = createFakeStripeGateway();
    const account = await gw.createExpressAccount({ organizationId: "o", idempotencyKey: "k" });
    const url = await createOnboardingLink(gw, { slug: "s", stripeAccountId: account.id }, "https://x.test");
    expect(url).toContain(account.id);
    expect(gw.calls.createAccountLink[0]).toEqual({
      accountId: account.id,
      refreshUrl: "https://x.test/admin/s/settings/payments/refresh",
      returnUrl: "https://x.test/admin/s/settings/payments?stripe=return",
    });
  });
});

describe("ensureConnectedAccount", () => {
  it("založí účet, uloží id a zapíše 1 audit řádek", async () => {
    const org = await seedOrg(t.db);
    const actor = await seedAppUser(t.db, "own1@x.test", { orgId: org.id, role: "owner" });
    const gw = createFakeStripeGateway();

    const res = await ensureConnectedAccount(t.db, gw, org.id, actor);
    expect(res?.created).toBe(true);
    expect((await getOrg(org.id)).stripeAccountId).toBe(res?.accountId);
    const rows = await audits(org.id, "stripe.account_create");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorId).toBe(actor);
  });

  it("dvě souběžná volání → 1 stripe_account_id, stejný idempotency key, 1 audit řádek", async () => {
    const org = await seedOrg(t.db);
    const actor = await seedAppUser(t.db, "own2@x.test", { orgId: org.id, role: "owner" });
    const gw = createFakeStripeGateway();

    const [a, b] = await Promise.all([
      ensureConnectedAccount(t.db, gw, org.id, actor),
      ensureConnectedAccount(t.db, gw, org.id, actor),
    ]);
    expect(a?.accountId).toBeDefined();
    expect(a?.accountId).toBe(b?.accountId);
    expect([a?.created, b?.created].filter(Boolean)).toHaveLength(1);
    expect((await getOrg(org.id)).stripeAccountId).toBe(a?.accountId);
    expect(gw.calls.createExpressAccount.length).toBeGreaterThanOrEqual(1);
    const keys = gw.calls.createExpressAccount.map((c) => c.idempotencyKey);
    expect(new Set(keys)).toEqual(new Set([connectIdempotencyKey(org.id)]));
    expect(await audits(org.id, "stripe.account_create")).toHaveLength(1);
  });

  it("existující účet se znovu nezakládá", async () => {
    const org = await seedOrg(t.db);
    const actor = await seedAppUser(t.db, "own3@x.test", { orgId: org.id, role: "owner" });
    const gw = createFakeStripeGateway();
    await ensureConnectedAccount(t.db, gw, org.id, actor);
    const again = await ensureConnectedAccount(t.db, gw, org.id, actor);
    expect(again?.created).toBe(false);
    expect(gw.calls.createExpressAccount).toHaveLength(1);
  });

  it("neexistující organizace → null, Stripe se nevolá", async () => {
    const gw = createFakeStripeGateway();
    const res = await ensureConnectedAccount(
      t.db,
      gw,
      "00000000-0000-4000-8000-000000000000",
      "00000000-0000-4000-8000-000000000001",
    );
    expect(res).toBeNull();
    expect(gw.calls.createExpressAccount).toHaveLength(0);
  });

  it("chyba Stripe → nic se neuloží", async () => {
    const org = await seedOrg(t.db);
    const actor = await seedAppUser(t.db, "own4@x.test", { orgId: org.id, role: "owner" });
    const gw = createFakeStripeGateway({ fail: { create: new Error("boom") } });
    await expect(ensureConnectedAccount(t.db, gw, org.id, actor)).rejects.toThrow("boom");
    expect((await getOrg(org.id)).stripeAccountId).toBeNull();
    expect(await audits(org.id, "stripe.account_create")).toHaveLength(0);
  });
});

describe("syncAccountStatus", () => {
  it("bez účtu → no_account, Stripe se nevolá", async () => {
    const org = await seedOrg(t.db);
    const gw = createFakeStripeGateway();
    expect(await syncAccountStatus(t.db, gw, org.id, null)).toEqual({ ok: false, reason: "no_account" });
    expect(gw.calls.retrieveAccount).toHaveLength(0);
  });

  it("uloží stav ze Stripe, audit jen při změně, ukládá jen kódy polí", async () => {
    const org = await seedOrg(t.db);
    const actor = await seedAppUser(t.db, "own5@x.test", { orgId: org.id, role: "owner" });
    const gw = createFakeStripeGateway();
    const ensured = await ensureConnectedAccount(t.db, gw, org.id, actor);
    const accountId = ensured!.accountId;

    const first = await syncAccountStatus(t.db, gw, org.id, actor);
    expect(first).toMatchObject({ ok: true, changed: true, state: "incomplete" });
    let o = await getOrg(org.id);
    expect(o.stripeRequirementsDue).toEqual(["business_type", "external_account", "tos_acceptance.date"]);
    expect(o.stripeSyncedAt).not.toBeNull();

    const second = await syncAccountStatus(t.db, gw, org.id, actor);
    expect(second).toMatchObject({ ok: true, changed: false });
    expect(await audits(org.id, "stripe.account_sync")).toHaveLength(1);

    gw.setAccount(accountId, {
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
      requirementsDue: [],
      disabledReason: null,
    });
    const third = await syncAccountStatus(t.db, gw, org.id, null);
    expect(third).toMatchObject({ ok: true, changed: true, state: "active" });
    o = await getOrg(org.id);
    expect(o).toMatchObject({
      stripeChargesEnabled: true,
      stripePayoutsEnabled: true,
      stripeDetailsSubmitted: true,
      stripeRequirementsDue: [],
      stripeDisabledReason: null,
    });
    const rows = await audits(org.id, "stripe.account_sync");
    expect(rows).toHaveLength(2);
    expect(rows.some((r) => r.actorId === null)).toBe(true);
  });

  it("chyba Stripe → stav beze změny", async () => {
    const org = await seedOrg(t.db);
    const actor = await seedAppUser(t.db, "own6@x.test", { orgId: org.id, role: "owner" });
    const ok = createFakeStripeGateway();
    await ensureConnectedAccount(t.db, ok, org.id, actor);
    const broken = createFakeStripeGateway({ fail: { retrieve: new Error("down") } });
    await expect(syncAccountStatus(t.db, broken, org.id, actor)).rejects.toThrow("down");
    expect((await getOrg(org.id)).stripeSyncedAt).toBeNull();
  });
});
