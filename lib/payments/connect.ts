import { and, eq, isNull, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { organizations } from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";
import type { ConnectAccountSnapshot, StripeGateway } from "./stripe";

/**
 * Stripe Connect onboarding organizace (PHASE_1 R2). Funkce berou `db` (nebo `tx`) a gateway
 * parametrem, takže se testují bez sítě. Z `requirements` se ukládají jen kódy polí.
 */

export type AccountUiState = "none" | "incomplete" | "pending" | "active" | "restricted";

export type OrgStripeState = {
  stripeAccountId: string | null;
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  stripeDetailsSubmitted: boolean;
  stripeRequirementsDue: readonly string[];
  stripeDisabledReason: string | null;
};

const PENDING_VERIFICATION = "requirements.pending_verification";

/**
 * Stav účtu pro UI.
 * - none: účet neexistuje
 * - incomplete: owner nedokončil formulář u Stripe (`details_submitted = false`)
 * - restricted: Stripe účet omezil (`disabled_reason` jiný než čekání na ověření) nebo chybí údaje
 * - active: platby i výplaty zapnuté a bez omezení
 * - pending: údaje odeslané, Stripe ověřuje
 */
export function accountUiState(org: OrgStripeState): AccountUiState {
  if (!org.stripeAccountId) return "none";
  if (!org.stripeDetailsSubmitted) return "incomplete";
  if (org.stripeDisabledReason && org.stripeDisabledReason !== PENDING_VERIFICATION) return "restricted";
  if (org.stripeChargesEnabled && org.stripePayoutsEnabled) return "active";
  if (org.stripeRequirementsDue.length > 0) return "restricted";
  return "pending";
}

export const connectIdempotencyKey = (orgId: string): string => `connect-account:${orgId}`;

export type EnsureAccountResult = { accountId: string; created: boolean };

/**
 * Založí Express účet organizace, pokud ještě nemá. Souběh: Stripe vrátí pro stejný idempotency key
 * stejný účet a `UPDATE … WHERE stripe_account_id IS NULL` projde jen jednou, druhý volající
 * si přečte už uložený účet. Organizace tak nikdy nemá víc než jeden účet.
 */
export async function ensureConnectedAccount(
  db: AnyDb,
  gw: StripeGateway,
  orgId: string,
  actorId: string,
): Promise<EnsureAccountResult | null> {
  const [org] = await db
    .select({ id: organizations.id, stripeAccountId: organizations.stripeAccountId })
    .from(organizations)
    .where(eq(organizations.id, orgId));
  if (!org) return null;
  if (org.stripeAccountId) return { accountId: org.stripeAccountId, created: false };

  const account = await gw.createExpressAccount({
    organizationId: orgId,
    idempotencyKey: connectIdempotencyKey(orgId),
  });

  try {
    return await claimAccount(db, orgId, actorId, account.id);
  } catch (error) {
    // Účet u Stripe existuje, ale v DB není. Jen id účtu (žádné osobní údaje); další pokus
    // dostane díky idempotency key stejný účet.
    console.error("stripe connect: uložení účtu do DB selhalo", account.id);
    throw error;
  }
}

async function claimAccount(
  db: AnyDb,
  orgId: string,
  actorId: string,
  accountId: string,
): Promise<EnsureAccountResult | null> {
  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(organizations)
      .set({ stripeAccountId: accountId, updatedAt: sql`now()` })
      .where(and(eq(organizations.id, orgId), isNull(organizations.stripeAccountId)))
      .returning({ id: organizations.id });
    if (claimed) {
      await recordAudit(tx, {
        actorId,
        organizationId: orgId,
        action: "stripe.account_create",
        entity: "organization",
        entityId: orgId,
        diff: { stripeAccountId: { from: null, to: accountId } },
      });
      return { accountId: accountId, created: true };
    }
    const [current] = await tx
      .select({ stripeAccountId: organizations.stripeAccountId })
      .from(organizations)
      .where(eq(organizations.id, orgId));
    if (!current?.stripeAccountId) return null;
    return { accountId: current.stripeAccountId, created: false };
  });
}

/** Absolutní URL jen z `NEXT_PUBLIC_APP_URL` (parametr `appUrl`), nikdy z hlavičky `Host`. */
export function onboardingUrls(appUrl: string, slug: string): { refreshUrl: string; returnUrl: string } {
  const base = `/admin/${encodeURIComponent(slug)}/settings/payments`;
  return {
    refreshUrl: new URL(`${base}/refresh`, appUrl).toString(),
    returnUrl: new URL(`${base}?stripe=return`, appUrl).toString(),
  };
}

/** Account Link `account_onboarding` pro existující účet organizace. */
export async function createOnboardingLink(
  gw: StripeGateway,
  org: { slug: string; stripeAccountId: string },
  appUrl: string,
): Promise<string> {
  const { refreshUrl, returnUrl } = onboardingUrls(appUrl, org.slug);
  const link = await gw.createAccountLink({ accountId: org.stripeAccountId, refreshUrl, returnUrl });
  return link.url;
}

export type SyncResult =
  | { ok: true; changed: boolean; state: AccountUiState; stale: boolean }
  | { ok: false; reason: "no_account" | "account_changed" };

type StatusFields = {
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  stripeDetailsSubmitted: boolean;
  stripeRequirementsDue: string[];
  stripeDisabledReason: string | null;
};

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

function fromSnapshot(s: ConnectAccountSnapshot): StatusFields {
  return {
    stripeChargesEnabled: s.chargesEnabled,
    stripePayoutsEnabled: s.payoutsEnabled,
    stripeDetailsSubmitted: s.detailsSubmitted,
    stripeRequirementsDue: [...s.requirementsDue].sort(),
    stripeDisabledReason: s.disabledReason,
  };
}

/** Stav účtu načtený ze Stripe; `fetchedAt` = čas PŘED voláním (konzervativní pořadí snapshotů). */
export type FetchedAccount = { accountId: string; snapshot: ConnectAccountSnapshot; fetchedAt: Date };

/**
 * Síťové volání `accounts.retrieve`. Volá se VŽDY mimo transakci, aby pomalý Stripe nedržel
 * zámek řádku organizace ani spojení z poolu.
 */
export async function fetchAccountSnapshot(
  gw: StripeGateway,
  accountId: string,
  now: () => Date = () => new Date(),
): Promise<FetchedAccount> {
  const fetchedAt = now();
  const snapshot = await gw.retrieveAccount(accountId);
  if (snapshot.id !== accountId) throw new Error("Stripe vrátil jiný účet, než byl požadován");
  return { accountId, snapshot, fetchedAt };
}

/**
 * Zapíše načtený stav. Volat UVNITŘ transakce: zamkne řádek organizace (`FOR UPDATE`), ověří, že
 * `stripe_account_id` je pořád ten načtený (jinak nic nezapíše), a přeskočí snapshot starší než
 * už uložený (`stripe_synced_at` = `fetchedAt` posledního zápisu), takže souběžná synchronizace
 * (webhook + tlačítko) nepřepíše novější stav starším. Audit jen při změně; `actorId = null` = systém.
 */
export async function applyAccountSnapshot(
  tx: AnyTx,
  orgId: string,
  fetched: FetchedAccount,
  actorId: string | null,
): Promise<SyncResult> {
  const [org] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for("update");
  if (!org?.stripeAccountId) return { ok: false, reason: "no_account" };
  if (org.stripeAccountId !== fetched.accountId) return { ok: false, reason: "account_changed" };

  const current: StatusFields = {
    stripeChargesEnabled: org.stripeChargesEnabled,
    stripePayoutsEnabled: org.stripePayoutsEnabled,
    stripeDetailsSubmitted: org.stripeDetailsSubmitted,
    stripeRequirementsDue: [...org.stripeRequirementsDue].sort(),
    stripeDisabledReason: org.stripeDisabledReason,
  };
  if (org.stripeSyncedAt && org.stripeSyncedAt.getTime() > fetched.fetchedAt.getTime()) {
    return {
      ok: true,
      changed: false,
      stale: true,
      state: accountUiState({ ...current, stripeAccountId: org.stripeAccountId }),
    };
  }

  const next = fromSnapshot(fetched.snapshot);
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  if (current.stripeChargesEnabled !== next.stripeChargesEnabled)
    diff.chargesEnabled = { from: current.stripeChargesEnabled, to: next.stripeChargesEnabled };
  if (current.stripePayoutsEnabled !== next.stripePayoutsEnabled)
    diff.payoutsEnabled = { from: current.stripePayoutsEnabled, to: next.stripePayoutsEnabled };
  if (current.stripeDetailsSubmitted !== next.stripeDetailsSubmitted)
    diff.detailsSubmitted = { from: current.stripeDetailsSubmitted, to: next.stripeDetailsSubmitted };
  if (!sameList(current.stripeRequirementsDue, next.stripeRequirementsDue))
    diff.requirementsDue = { from: current.stripeRequirementsDue, to: next.stripeRequirementsDue };
  if (current.stripeDisabledReason !== next.stripeDisabledReason)
    diff.disabledReason = { from: current.stripeDisabledReason, to: next.stripeDisabledReason };

  const changed = Object.keys(diff).length > 0;
  await tx
    .update(organizations)
    .set({ ...next, stripeSyncedAt: fetched.fetchedAt, ...(changed ? { updatedAt: sql`now()` } : {}) })
    .where(eq(organizations.id, orgId));
  if (changed) {
    await recordAudit(tx, {
      actorId,
      organizationId: orgId,
      action: "stripe.account_sync",
      entity: "organization",
      entityId: orgId,
      diff,
    });
  }
  return {
    ok: true,
    changed,
    stale: false,
    state: accountUiState({ ...next, stripeAccountId: org.stripeAccountId }),
  };
}

/**
 * Načte stav účtu ze Stripe (`accounts.retrieve`, payload události se nepoužívá) a uloží ho.
 * Pořadí: přečíst `stripe_account_id` → síť mimo tx → krátká tx s `FOR UPDATE` a zápisem.
 */
export async function syncAccountStatus(
  db: AnyDb,
  gw: StripeGateway,
  orgId: string,
  actorId: string | null,
): Promise<SyncResult> {
  const [org] = await db
    .select({ stripeAccountId: organizations.stripeAccountId })
    .from(organizations)
    .where(eq(organizations.id, orgId));
  if (!org?.stripeAccountId) return { ok: false, reason: "no_account" };

  const fetched = await fetchAccountSnapshot(gw, org.stripeAccountId);
  return db.transaction((tx) => applyAccountSnapshot(tx, orgId, fetched, actorId));
}

