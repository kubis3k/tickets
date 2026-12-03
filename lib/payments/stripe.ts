import "server-only";
import Stripe from "stripe";
import { brand } from "@/lib/config/brand";
import { getStripeEnv } from "@/lib/config/env";

/**
 * Jediné místo, kde aplikace mluví se Stripe API (SPEC §3). Business logika (`lib/payments/connect.ts`)
 * pracuje jen s rozhraním `StripeGateway`, testy používají `createFakeStripeGateway()` bez sítě.
 */

/** Pevná verze Stripe API; musí odpovídat nainstalovanému SDK (`stripe` je v package.json bez `^`). */
export const STRIPE_API_VERSION = "2026-11-18.endive" as const;

/** Stav Connect účtu zúžený na to, co aplikace ukládá (žádné osobní údaje ze Stripe). */
export type ConnectAccountSnapshot = {
  id: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  /** jen kódy polí z `requirements.currently_due` */
  requirementsDue: string[];
  disabledReason: string | null;
};

export type CreateExpressAccountInput = {
  organizationId: string;
  /** stabilní klíč, aby opakované volání nevytvořilo druhý účet (R2: `connect-account:{orgId}`) */
  idempotencyKey: string;
};

export type CreateAccountLinkInput = {
  accountId: string;
  /** absolutní URL složené z `NEXT_PUBLIC_APP_URL`, nikdy z hlavičky `Host` */
  refreshUrl: string;
  returnUrl: string;
};

export type AccountLinkResult = { url: string; expiresAt: Date };

/** Ověřená webhook událost zúžená na pole, která handler potřebuje. */
export type StripeWebhookEvent = {
  id: string;
  type: string;
  /** Connect účet (`acct_…`), null = platformní událost */
  account: string | null;
  livemode: boolean;
  created: Date;
};

export class StripeSignatureError extends Error {
  constructor() {
    super("Neplatný podpis Stripe webhooku");
    this.name = "StripeSignatureError";
  }
}

export interface StripeGateway {
  createExpressAccount(input: CreateExpressAccountInput): Promise<ConnectAccountSnapshot>;
  createAccountLink(input: CreateAccountLinkInput): Promise<AccountLinkResult>;
  retrieveAccount(accountId: string): Promise<ConnectAccountSnapshot>;
  /** Ověří podpis Connect webhooku; při neplatném podpisu vyhodí `StripeSignatureError`. */
  constructEvent(rawBody: string, signatureHeader: string | null): StripeWebhookEvent;
}

export function toAccountSnapshot(account: Stripe.Account): ConnectAccountSnapshot {
  return {
    id: account.id,
    chargesEnabled: account.charges_enabled === true,
    payoutsEnabled: account.payouts_enabled === true,
    detailsSubmitted: account.details_submitted === true,
    requirementsDue: [...(account.requirements?.currently_due ?? [])],
    disabledReason: account.requirements?.disabled_reason ?? null,
  };
}

function toWebhookEvent(event: Stripe.Event): StripeWebhookEvent {
  return {
    id: event.id,
    type: event.type,
    account: event.account ?? null,
    livemode: event.livemode,
    created: new Date(event.created * 1000),
  };
}

/** Parametry založení Express účtu podle R2 (country CZ, ruční payouty, vazba na organizaci). */
export function expressAccountParams(organizationId: string): Stripe.AccountCreateParams {
  return {
    type: "express",
    country: "CZ",
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    settings: { payouts: { schedule: { interval: "manual" } } },
    metadata: { organization_id: organizationId },
  };
}

export type GatewayOptions = { timeoutMs: number; maxNetworkRetries: number };

/** Admin akce (owner čeká na odpověď, retry pomůže při výpadku sítě). */
export const DEFAULT_GATEWAY_OPTIONS: GatewayOptions = { timeoutMs: 20_000, maxNetworkRetries: 2 };
/**
 * Webhook: krátký timeout a bez retry. Opakování zajistí Stripe redelivery (handler vrátí 500)
 * a dlouhé čekání by drželo funkci i spojení do DB.
 */
export const WEBHOOK_GATEWAY_OPTIONS: GatewayOptions = { timeoutMs: 5_000, maxNetworkRetries: 0 };

export function stripeClientConfig(options: GatewayOptions): Stripe.StripeConfig {
  return {
    apiVersion: STRIPE_API_VERSION,
    maxNetworkRetries: options.maxNetworkRetries,
    timeout: options.timeoutMs,
    appInfo: { name: brand.name, url: `https://${brand.domain}` },
  };
}

/**
 * Produkční gateway. Klíče se čtou až tady (ne při startu), takže build, testy i dev bez Stripe
 * fungují; bez klíčů vyhodí `EnvValidationError` jen s názvy proměnných.
 */
export function createStripeGateway(options: GatewayOptions = DEFAULT_GATEWAY_OPTIONS): StripeGateway {
  const env = getStripeEnv();
  const stripe = new Stripe(env.STRIPE_SECRET_KEY, stripeClientConfig(options));

  return {
    async createExpressAccount({ organizationId, idempotencyKey }) {
      const account = await stripe.accounts.create(expressAccountParams(organizationId), {
        idempotencyKey,
      });
      return toAccountSnapshot(account);
    },
    async createAccountLink({ accountId, refreshUrl, returnUrl }) {
      const link = await stripe.accountLinks.create({
        account: accountId,
        type: "account_onboarding",
        refresh_url: refreshUrl,
        return_url: returnUrl,
      });
      return { url: link.url, expiresAt: new Date(link.expires_at * 1000) };
    },
    async retrieveAccount(accountId) {
      return toAccountSnapshot(await stripe.accounts.retrieve(accountId));
    },
    constructEvent(rawBody, signatureHeader) {
      if (!signatureHeader) throw new StripeSignatureError();
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(rawBody, signatureHeader, env.STRIPE_CONNECT_WEBHOOK_SECRET);
      } catch {
        // detail chyby SDK se nepropaguje (může obsahovat části hlavičky)
        throw new StripeSignatureError();
      }
      return toWebhookEvent(event);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Fake pro testy (žádná síť). Chová se jako Stripe tam, kde na tom stojí invarianty:
// stejný idempotency key → stejný účet, podpis webhooku ověřuje skutečné SDK.
// ---------------------------------------------------------------------------------------------

export const FAKE_WEBHOOK_SECRET = "whsec_fake_test_secret";

export type FakeStripeGateway = StripeGateway & {
  /** přepíše stav účtu (simulace dokončení onboardingu / omezení účtu) */
  setAccount(accountId: string, patch: Partial<Omit<ConnectAccountSnapshot, "id">>): void;
  /** podepíše payload stejně jako Stripe (pro testy webhooku) */
  signPayload(rawBody: string, secret?: string): string;
  readonly calls: {
    createExpressAccount: CreateExpressAccountInput[];
    createAccountLink: CreateAccountLinkInput[];
    retrieveAccount: string[];
  };
};

/** Společné pro všechny fake gateway, aby si dvě organizace v jedné testovací DB nesdílely `acct_…` (unique). */
let fakeAccountSeq = 0;

export function createFakeStripeGateway(
  options: { webhookSecret?: string; fail?: Partial<Record<"create" | "link" | "retrieve", Error>> } = {},
): FakeStripeGateway {
  const secret = options.webhookSecret ?? FAKE_WEBHOOK_SECRET;
  const accounts = new Map<string, ConnectAccountSnapshot>();
  const byIdempotencyKey = new Map<string, string>();
  const calls: FakeStripeGateway["calls"] = { createExpressAccount: [], createAccountLink: [], retrieveAccount: [] };

  const get = (accountId: string): ConnectAccountSnapshot => {
    const account = accounts.get(accountId);
    if (!account) throw new Error("No such account");
    return { ...account, requirementsDue: [...account.requirementsDue] };
  };

  return {
    calls,
    async createExpressAccount(input) {
      calls.createExpressAccount.push(input);
      if (options.fail?.create) throw options.fail.create;
      const existing = byIdempotencyKey.get(input.idempotencyKey);
      if (existing) return get(existing);
      fakeAccountSeq += 1;
      const id = `acct_fake${String(fakeAccountSeq).padStart(6, "0")}`;
      accounts.set(id, {
        id,
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        requirementsDue: ["business_type", "external_account", "tos_acceptance.date"],
        disabledReason: "requirements.past_due",
      });
      byIdempotencyKey.set(input.idempotencyKey, id);
      return get(id);
    },
    async createAccountLink(input) {
      calls.createAccountLink.push(input);
      if (options.fail?.link) throw options.fail.link;
      get(input.accountId);
      return {
        url: `https://connect.stripe.test/setup/${input.accountId}`,
        expiresAt: new Date(Date.now() + 5 * 60_000),
      };
    },
    async retrieveAccount(accountId) {
      calls.retrieveAccount.push(accountId);
      if (options.fail?.retrieve) throw options.fail.retrieve;
      return get(accountId);
    },
    constructEvent(rawBody, signatureHeader) {
      if (!signatureHeader) throw new StripeSignatureError();
      let event: Stripe.Event;
      try {
        event = Stripe.webhooks.constructEvent(rawBody, signatureHeader, secret);
      } catch {
        throw new StripeSignatureError();
      }
      return toWebhookEvent(event);
    },
    setAccount(accountId, patch) {
      accounts.set(accountId, { ...get(accountId), ...patch, id: accountId });
    },
    signPayload(rawBody, signWith = secret) {
      return Stripe.webhooks.generateTestHeaderString({ payload: rawBody, secret: signWith });
    },
  };
}
