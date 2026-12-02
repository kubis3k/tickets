import "server-only";
import { sql } from "drizzle-orm";
import { authUsers } from "@/lib/db/schema/auth";
import type { AnyDb } from "@/lib/db/types";

export type AuthAccount = { id: string; confirmed: boolean; createdAt: Date | null };

/**
 * Stav auth účtu podle e-mailu (čtení `auth.users`; zápisy jen přes Supabase Auth API).
 * `confirmed` = e-mail prokázaný (odkazem nebo pozvánkou).
 */
export async function findAuthAccountByEmail(
  db: AnyDb,
  email: string,
): Promise<AuthAccount | null> {
  const [row] = await db
    .select({
      id: authUsers.id,
      confirmedAt: authUsers.emailConfirmedAt,
      createdAt: authUsers.createdAt,
    })
    .from(authUsers)
    .where(sql`lower(${authUsers.email}) = ${email.trim().toLowerCase()}`)
    .limit(1);
  return row ? { id: row.id, confirmed: row.confirmedAt !== null, createdAt: row.createdAt } : null;
}

/**
 * Atomicky smaže nepotvrzený auth účet starší než `createdBefore`, jen pokud nemá řádek
 * `users` ani `customers`. Jeden DELETE: souběžné potvrzení, přijetí pozvánky nebo vznik
 * `customers` mezi čtením a mazáním účet ochrání (podmínky se vyhodnotí v témže příkazu).
 * Vrací true, když byl účet smazán.
 */
export async function deleteStalePendingAccount(
  db: AnyDb,
  id: string,
  createdBefore: Date,
): Promise<boolean> {
  const res = await db.execute(sql`
    DELETE FROM auth.users u
    WHERE u.id = ${id}
      AND u.email_confirmed_at IS NULL
      AND u.created_at < ${createdBefore.toISOString()}::timestamptz
      AND NOT EXISTS (SELECT 1 FROM public.users pu WHERE pu.id = u.id)
      AND NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.auth_user_id = u.id)
    RETURNING u.id`);
  const rows: unknown = Array.isArray(res) ? res : (res as { rows?: unknown }).rows;
  return Array.isArray(rows) && rows.length > 0;
}
