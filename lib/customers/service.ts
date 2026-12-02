import "server-only";
import { headers } from "next/headers";
import { clientIp } from "@/lib/auth/throttle";
import { getAuthRepo } from "@/lib/auth/repo";
import { getAuthSession, getCustomerSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/auth/supabase-admin";
import { createSupabaseServerClient } from "@/lib/auth/supabase-server";
import type { CustomerUser } from "@/lib/auth/types";
import { getClientEnv } from "@/lib/config/env.client";
import { getDb } from "@/lib/db/client";
import {
  createCustomerAuthService,
  createSupabaseCustomerAdmin,
  createSupabaseCustomerSession,
  type CustomerAuthService,
} from "./auth-service";
import { createCustomerMailer } from "./mailer";

/** Produkční zapojení služby (DB, service role, cookies session, Resend/outbox). */
export function getCustomerAuthService(): CustomerAuthService {
  return createCustomerAuthService({
    db: getDb(),
    admin: createSupabaseCustomerAdmin(createSupabaseAdminClient()),
    session: async () => createSupabaseCustomerSession(await createSupabaseServerClient()),
    mailer: createCustomerMailer(),
    appUrl: getClientEnv().NEXT_PUBLIC_APP_URL,
  });
}

/** IP klienta pro throttle (nikdy se neloguje ani neukládá čitelně). */
export async function requestIp(): Promise<string> {
  return clientIp(await headers());
}

/** E-mail jakékoli aktuální session (jen pro varování na potvrzovací stránce), jinak null. */
export async function getSessionEmail(): Promise<string | null> {
  return (await getAuthSession())?.email ?? null;
}

/**
 * Přihlášený zákazník bez redirectu (pro stránky přihlášení/registrace: přihlášeného pošlou
 * na /ucet). Přístup chrání `requireCustomer`, tohle není guard.
 */
export async function getCurrentCustomer(): Promise<CustomerUser | null> {
  const session = await getCustomerSession();
  if (!session) return null;
  const customer = await getAuthRepo().findCustomer(session.id);
  return customer
    ? { id: session.id, email: session.email, customerId: customer.id, name: customer.name }
    : null;
}
