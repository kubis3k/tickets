/**
 * Checklist pořadatele na Přehledu (UX „Flow: pořadatel"): Fakturační údaje, Napojit Stripe,
 * Smlouvy, První akce. Čistá funkce; zdroj dat načte stránka.
 */

export type OnboardingKey = "billing" | "stripe" | "contracts" | "first_event";

export type OnboardingItem = { key: OnboardingKey; done: boolean; href: string };

export type OnboardingOrg = {
  slug: string;
  stripeChargesEnabled: boolean;
  legalName: string | null;
  ico: string | null;
  street: string | null;
  city: string | null;
  zip: string | null;
  invoicePrefix: string | null;
};

const filled = (v: string | null): boolean => v !== null && v.trim() !== "";

/** Stejná sada polí jako položka `billing` v `publishChecklist` (`lib/events/publish.ts`). */
export function billingComplete(org: OnboardingOrg): boolean {
  return [org.legalName, org.ico, org.street, org.city, org.zip, org.invoicePrefix].every(filled);
}

export function orgOnboarding(input: {
  org: OnboardingOrg;
  contractsAccepted: boolean;
  eventCount: number;
}): OnboardingItem[] {
  const base = `/admin/${encodeURIComponent(input.org.slug)}`;
  return [
    { key: "billing", done: billingComplete(input.org), href: `${base}/settings` },
    { key: "stripe", done: input.org.stripeChargesEnabled, href: `${base}/settings/payments` },
    { key: "contracts", done: input.contractsAccepted, href: `${base}/settings/contracts` },
    { key: "first_event", done: input.eventCount > 0, href: `${base}/events/new` },
  ];
}
