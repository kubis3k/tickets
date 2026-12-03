import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { createStripeGateway, WEBHOOK_GATEWAY_OPTIONS } from "@/lib/payments/stripe";
import { handleConnectWebhook } from "@/lib/payments/stripe-events";

/** Connect webhook Stripe. Podpis se ověřuje nad syrovým tělem; logika je v `lib/payments/stripe-events.ts`. */
// public: podpis Stripe webhooku
export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody = await request.text();
  let gateway: ReturnType<typeof createStripeGateway>;
  try {
    gateway = createStripeGateway(WEBHOOK_GATEWAY_OPTIONS);
  } catch {
    // Chybí nebo je neplatná konfigurace Stripe; Stripe doručení zopakuje.
    console.error("stripe webhook: gateway není nakonfigurovaná");
    return NextResponse.json({ error: "config" }, { status: 500 });
  }
  const outcome = await handleConnectWebhook(
    getDb(),
    gateway,
    rawBody,
    request.headers.get("stripe-signature"),
  );
  // Odpověď bez detailů (špatný podpis i chyba vrací jen stavový kód).
  return NextResponse.json(
    outcome.status === 200 ? { received: true } : { error: outcome.result },
    { status: outcome.status },
  );
}
