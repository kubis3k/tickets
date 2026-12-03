import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getClientEnv } from "@/lib/config/env.client";
import { getDb } from "@/lib/db/client";
import { getOrganization } from "@/lib/orgs/organizations";
import { createOnboardingLink } from "@/lib/payments/connect";
import { createStripeGateway } from "@/lib/payments/stripe";

const paramsSchema = z.object({ orgSlug: z.string().min(1).max(100) });

/**
 * Stripe sem vrací vlastníka, když odkaz na onboarding vypršel nebo byl použit. Vystaví nový
 * Account Link a přesměruje na něj (303). Účet nezakládá (jen pokračuje ve stávajícím).
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orgSlug: string }> },
): Promise<NextResponse> {
  const { org } = await requireOrgRoleBySlug((await context.params).orgSlug, ["owner"]);
  const parsed = paramsSchema.safeParse(await context.params);
  const appUrl = getClientEnv().NEXT_PUBLIC_APP_URL;
  const back = (query = "") =>
    NextResponse.redirect(new URL(`/admin/${encodeURIComponent(org.slug)}/settings/payments${query}`, appUrl), 303);
  if (!parsed.success) return back();

  const row = await getOrganization(getDb(), org.id);
  if (!row?.stripeAccountId) return back();

  try {
    const url = await createOnboardingLink(
      createStripeGateway(),
      { slug: org.slug, stripeAccountId: row.stripeAccountId },
      appUrl,
    );
    return NextResponse.redirect(url, 303);
  } catch {
    return back();
  }
}
