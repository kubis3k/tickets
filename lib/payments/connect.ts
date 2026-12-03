import { and, eq, isNull, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { organizations } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";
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

  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(organizations)
      .set({ stripeAccountId: account.id, updatedAt: sql`now()` })
      .where(and(eq(organizations.id, orgId), isNull(organizations.stripeAccountId)))
      .returning({ id: organizations.id });
    if (claimed) {
      await recordAudit(tx, {
        actorId,
        organizationId: orgId,
        action: "stripe.account_create",
        entity: "organization",
        entityId: orgId,
        diff: { stripeAccountId: { from: null, to: account.id } },
      });
      return { accountId: account.id, created: true };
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
  | { ok: true; changed: boolean; state: AccountUiState }
  | { ok: false; reason: "no_account" };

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

/**
 * Načte stav účtu ze Stripe (`accounts.retrieve`, payload události se nepoužívá) a uloží ho.
 * Řádek organizace se zamkne PŘED načtením, takže dvě souběžné synchronizace (webhook + tlačítko)
 * se serializují a pozdější zápis nikdy nepřepíše novější stav starším. Audit jen při změně;
 * `actorId = null` = systém (webhook). Volat s `db` i `tx` (uvnitř tx jde o savepoint).
 */
export async function syncAccountStatus(
  db: AnyDb,
  gw: StripeGateway,
  orgId: string,
  actorId: string | null,
): Promise<SyncResult> {
  return db.transaction(async (tx) => {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for("update");
    if (!org?.stripeAccountId) return { ok: false as const, reason: "no_account" as const };

    const snapshot = await gw.retrieveAccount(org.stripeAccountId);
    if (snapshot.id !== org.stripeAccountId) throw new Error("Stripe vrátil jiný účet, než byl požadován");
    const next = fromSnapshot(snapshot);

    const diff: Record<string, { from: unknown; to: unknown }> = {};
    if (org.stripeChargesEnabled !== next.stripeChargesEnabled)
      diff.chargesEnabled = { from: org.stripeChargesEnabled, to: next.stripeChargesEnabled };
    if (org.stripePayoutsEnabled !== next.stripePayoutsEnabled)
      diff.payoutsEnabled = { from: org.stripePayoutsEnabled, to: next.stripePayoutsEnabled };
    if (org.stripeDetailsSubmitted !== next.stripeDetailsSubmitted)
      diff.detailsSubmitted = { from: org.stripeDetailsSubmitted, to: next.stripeDetailsSubmitted };
    if (!sameList([...org.stripeRequirementsDue].sort(), next.stripeRequirementsDue))
      diff.requirementsDue = { from: org.stripeRequirementsDue, to: next.stripeRequirementsDue };
    if (org.stripeDisabledReason !== next.stripeDisabledReason)
      diff.disabledReason = { from: org.stripeDisabledReason, to: next.stripeDisabledReason };

    const changed = Object.keys(diff).length > 0;
    await tx
      .update(organizations)
      .set({ ...next, stripeSyncedAt: sql`now()`, ...(changed ? { updatedAt: sql`now()` } : {}) })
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
    return { ok: true as const, changed, state: accountUiState({ ...next, stripeAccountId: org.stripeAccountId }) };
  });
}
