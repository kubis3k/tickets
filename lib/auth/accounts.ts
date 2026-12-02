import "server-only";
import { sql } from "drizzle-orm";
import { authUsers } from "@/lib/db/schema/auth";
import type { AnyDb } from "@/lib/db/types";

export type AuthAccount = { id: string; confirmed: boolean; createdAt: Date | null };

/**
 * Stav auth účtu podle e-mailu (čtení `auth.users`; zápisy jen přes Supabase Auth API).
 * `confirmed` = e-mail prokázaný (odkazem nebo pozvánkou).
 */
export async function findAuthAccountByEmail(db: AnyDb, email: string): Promise<AuthAccount | null> {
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
