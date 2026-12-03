import { eq, sql } from "drizzle-orm";
import { organizations, stripeEvents } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";
import { applyAccountSnapshot, fetchAccountSnapshot } from "./connect";
import { StripeSignatureError, type StripeGateway, type StripeWebhookEvent } from "./stripe";

/**
 * Connect webhook (PHASE_1 R1). Pořadí: ověření podpisu → (jen `account.updated`) organizace podle
 * `event.account` → `accounts.retrieve` MIMO transakci (síť nedrží zámek) → jedna krátká transakce:
 * `INSERT stripe_events ON CONFLICT DO NOTHING RETURNING` + zápis stavu účtu (`FOR UPDATE`, kontrola,
 * že účet organizace se mezitím nezměnil). Chyba = rollback včetně řádku `stripe_events`, handler
 * vrátí 500 a Stripe událost zopakuje. Neznámý účet se do `stripe_events` nezapisuje, aby pozdější
 * doručení po uložení `stripe_account_id` nebylo zahozené jako duplicita.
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

/** Účet organizace se mezi načtením a zápisem změnil → rollback (nic se nezapíše). */
class AccountChangedError extends Error {}

export async function processConnectEvent(
  db: AnyDb,
  gw: StripeGateway,
  event: StripeWebhookEvent,
): Promise<Extract<WebhookOutcome, { status: 200 }>> {
  // Ostatní typy (a live události při test klíči) se zpracují až ve F2; nic se nezapisuje.
  if (event.type !== HANDLED_EVENT_TYPE || event.livemode) return { status: 200, result: "ignored" };

  // Už zpracované doručení: Stripe se znovu nevolá. Souběžné duplicity rozhodne až INSERT v tx.
  const [seen] = await db.select({ id: stripeEvents.id }).from(stripeEvents).where(eq(stripeEvents.id, event.id));
  if (seen) return { status: 200, result: "duplicate" };

  if (!event.account) return { status: 200, result: "unknown_account" };
  const [org] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.stripeAccountId, event.account));
  if (!org) return { status: 200, result: "unknown_account" };

  const fetched = await fetchAccountSnapshot(gw, event.account);

  try {
    return await db.transaction(async (tx) => {
      if (!(await claimEvent(tx, event))) return { status: 200 as const, result: "duplicate" as const };
      const applied = await applyAccountSnapshot(tx, org.id, fetched, null);
      if (!applied.ok) throw new AccountChangedError();
      await markProcessed(tx, event.id);
      return { status: 200 as const, result: "processed" as const };
    });
  } catch (error) {
    if (error instanceof AccountChangedError) return { status: 200, result: "unknown_account" };
    throw error;
  }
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
