"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getClientEnv } from "@/lib/config/env.client";
import { EnvValidationError } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { cs } from "@/lib/i18n/cs";
import type { OrgFormState } from "@/lib/orgs/state";
import { createOnboardingLink, ensureConnectedAccount, syncAccountStatus } from "@/lib/payments/connect";
import { createStripeGateway } from "@/lib/payments/stripe";

const e = cs.payments.errors;
// Akce nemají žádný uživatelský vstup kromě slugu z URL (už ověřeného guardem).
const slugSchema = z.string().min(1).max(100);

/** `orgId` bere vždy z guardu (slug → organizace, kde je volající owner nebo platform admin). */
export async function startOnboardingAction(slug: string): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, ["owner"]);
  if (!slugSchema.safeParse(slug).success) return { error: cs.orgAdmin.errors.invalidInput };

  let url: string;
  try {
    const gw = createStripeGateway();
    const ensured = await ensureConnectedAccount(getDb(), gw, org.id, user.id);
    if (!ensured) return { error: cs.orgAdmin.errors.notFound };
    url = await createOnboardingLink(
      gw,
      { slug: org.slug, stripeAccountId: ensured.accountId },
      getClientEnv().NEXT_PUBLIC_APP_URL,
    );
  } catch (error) {
    return { error: error instanceof EnvValidationError ? e.notConfigured : e.stripeFailed };
  }
  // redirect() mimo try/catch (vyhazuje speciální výjimku)
  redirect(url);
}

export async function refreshStripeStatusAction(slug: string): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, ["owner"]);
  if (!slugSchema.safeParse(slug).success) return { error: cs.orgAdmin.errors.invalidInput };

  try {
    const result = await syncAccountStatus(getDb(), createStripeGateway(), org.id, user.id);
    if (!result.ok) return { error: e.noAccount };
  } catch (error) {
    return { error: error instanceof EnvValidationError ? e.notConfigured : e.syncFailed };
  }
  revalidatePath(`/admin/${org.slug}/settings/payments`);
  return { ok: true, message: cs.payments.refreshed };
}
