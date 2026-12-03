import { eq, sql } from "drizzle-orm";
import { organizations, stripeEvents } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";
import { syncAccountStatus } from "./connect";
import { StripeSignatureError, type StripeGateway, type StripeWebhookEvent } from "./stripe";

/**
 * Connect webhook (PHASE_1 R1). Pořadí: ověření podpisu → (jen `account.updated`) jedna transakce:
 * `INSERT stripe_events ON CONFLICT DO NOTHING` + synchronizace stavu účtu z `accounts.retrieve`.
 * Chyba = rollback včetně řádku `stripe_events`, handler vrátí 500 a Stripe událost zopakuje.
 */

export const HANDLED_EVENT_TYPE = "account.updated";

export type WebhookOutcome =
  | { status: 200; result: "processed" | "duplicate" | "unknown_account" | "ignored" }
  | { status: 400; result: "invalid_signature" }
  | { status: 500; result: "error" };

/** Vloží událost; `false` = už existuje (duplicitní doručení). */
async function claimEvent(tx: AnyDb, event: StripeWebhookEvent): Promise<boolean> {
  const inserted = await tx
    .insert(stripeEvents)
    .values({ id: event.id, type: event.type, accountId: event.account })
    .onConflictDoNothing()
    .returning({ id: stripeEvents.id });
  return inserted.length > 0;
}

async function markProcessed(tx: AnyDb, eventId: string): Promise<void> {
  await tx.update(stripeEvents).set({ processedAt: sql`now()` }).where(eq(stripeEvents.id, eventId));
}

export async function processConnectEvent(
  db: AnyDb,
  gw: StripeGateway,
  event: StripeWebhookEvent,
): Promise<Extract<WebhookOutcome, { status: 200 }>> {
  // Ostatní typy (a live události při test klíči) se zpracují až ve F2; nic se nezapisuje.
  if (event.type !== HANDLED_EVENT_TYPE || event.livemode) return { status: 200, result: "ignored" };

  return db.transaction(async (tx) => {
    if (!(await claimEvent(tx, event))) return { status: 200 as const, result: "duplicate" as const };

    let result: "processed" | "unknown_account" = "unknown_account";
    if (event.account) {
      const [org] = await tx
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.stripeAccountId, event.account));
      if (org) {
        await syncAccountStatus(tx, gw, org.id, null);
        result = "processed";
      }
    }
    await markProcessed(tx, event.id);
    return { status: 200 as const, result };
  });
}

/** Celý průběh požadavku; route handler jen předá syrové tělo a hlavičku. */
export async function handleConnectWebhook(
  db: AnyDb,
  gw: StripeGateway,
  rawBody: string,
  signature: string | null,
): Promise<WebhookOutcome> {
  let event: StripeWebhookEvent;
  try {
    event = gw.constructEvent(rawBody, signature);
  } catch (error) {
    if (error instanceof StripeSignatureError) return { status: 400, result: "invalid_signature" };
    throw error;
  }
  try {
    return await processConnectEvent(db, gw, event);
  } catch {
    // Bez detailu chyby: může nést data ze Stripe. Stripe doručení zopakuje.
    console.error("stripe webhook: zpracování selhalo", event.id);
    return { status: 500, result: "error" };
  }
}
