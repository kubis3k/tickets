import { notFound } from "next/navigation";
import { StripeActionForm } from "@/components/payments/stripe-action-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { formatCzDate } from "@/lib/email/templates/Invite";
import { cs } from "@/lib/i18n/cs";
import { getOrganization } from "@/lib/orgs/organizations";
import { accountUiState, syncAccountStatus, type AccountUiState } from "@/lib/payments/connect";
import { requirementLabels } from "@/lib/payments/requirements";
import { createStripeGateway } from "@/lib/payments/stripe";
import { cn } from "@/lib/utils";
import { refreshStripeStatusAction, startOnboardingAction } from "./actions";

const STRIPE_EXPRESS_LOGIN = "https://connect.stripe.com/express_login";
const STRIPE_AGREEMENT = "https://stripe.com/legal/connect-account";

const BADGE: Record<AccountUiState, "draft" | "accent" | "on_sale" | "cancelled"> = {
  none: "draft",
  incomplete: "accent",
  pending: "accent",
  active: "on_sale",
  restricted: "cancelled",
};

export default async function OrgPaymentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ stripe?: string }>;
}) {
  const { org: ref, user } = await requireOrgRoleBySlug((await params).orgSlug, ["owner"]);
  const t = cs.payments;

  // Návrat z onboardingu: stav se vždy znovu načte ze Stripe (nikdy z parametru v URL).
  let syncError: string | null = null;
  if ((await searchParams).stripe === "return") {
    try {
      await syncAccountStatus(getDb(), createStripeGateway(), ref.id, user.id);
    } catch {
      syncError = t.errors.syncFailed;
    }
  }

  const org = await getOrganization(getDb(), ref.id);
  if (!org) notFound();
  const state = accountUiState(org);
  const labels = requirementLabels(org.stripeRequirementsDue);
  const start = startOnboardingAction.bind(null, org.slug);
  const refresh = refreshStripeStatusAction.bind(null, org.slug);

  return (
    <main className="space-y-6">
      <h1 className="font-display text-[32px]">{t.title}</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t.cardTitle}</CardTitle>
          <CardDescription>{t.cardIntro}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted">{t.stateLabel}</span>
            <Badge variant={BADGE[state]}>{t.states[state]}</Badge>
          </div>
          <p className="text-sm">{t.stateHint[state]}</p>

          {syncError ? (
            <p role="alert" className="text-sm text-danger">
              {syncError}
            </p>
          ) : null}

          {labels.length > 0 && state !== "active" ? (
            <section aria-labelledby="stripe-requirements" className="space-y-2 rounded-card bg-warn-bg p-4 text-warn-fg">
              <h2 id="stripe-requirements" className="text-sm font-semibold">
                {t.requirementsTitle}
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {labels.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <div className="flex flex-wrap items-start gap-3">
            {state === "active" || state === "pending" ? (
              <a
                href={STRIPE_EXPRESS_LOGIN}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "default" }))}
              >
                {t.actions.open}
              </a>
            ) : (
              <StripeActionForm
                action={start}
                label={state === "none" ? t.actions.connect : t.actions.continue}
              />
            )}
            {state !== "none" ? (
              <StripeActionForm action={refresh} label={t.actions.refresh} variant="secondary" />
            ) : null}
          </div>

          <p className="text-xs text-muted">
            {org.stripeSyncedAt ? t.syncedAt(formatCzDate(org.stripeSyncedAt)) : t.neverSynced}
          </p>
          <p className="text-xs text-muted">
            {t.agreementText}{" "}
            <a
              href={STRIPE_AGREEMENT}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-accent underline outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              {t.agreementLink}
            </a>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
