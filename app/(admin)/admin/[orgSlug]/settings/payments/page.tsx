import { notFound } from "next/navigation";
import { StripeCard } from "@/components/payments/stripe-card";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { formatCzDate } from "@/lib/email/templates/Invite";
import { cs } from "@/lib/i18n/cs";
import { getOrganization } from "@/lib/orgs/organizations";
import { accountUiState, syncAccountStatus } from "@/lib/payments/connect";
import { requirementLabels } from "@/lib/payments/requirements";
import { createStripeGateway } from "@/lib/payments/stripe";
import { refreshStripeStatusAction, startOnboardingAction } from "./actions";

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

  return (
    <main className="space-y-6">
      <h1 className="font-display text-[32px]">{t.title}</h1>
      <StripeCard
        state={accountUiState(org)}
        requirementLabels={requirementLabels(org.stripeRequirementsDue)}
        syncedAtLabel={org.stripeSyncedAt ? t.syncedAt(formatCzDate(org.stripeSyncedAt)) : null}
        syncError={syncError}
        start={startOnboardingAction.bind(null, org.slug)}
        refresh={refreshStripeStatusAction.bind(null, org.slug)}
      />
    </main>
  );
}
