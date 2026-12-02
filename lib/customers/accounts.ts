import { eq } from "drizzle-orm";
import { customers } from "@/lib/db/schema";
import type { AnyDb, AnyTx } from "@/lib/db/types";

export type CustomerAccount = { id: string; email: string; name: string | null };

/**
 * Zajistí řádek `customers` pro auth uživatele (při potvrzení e-mailu / prvním přihlášení).
 * Jeden INSERT … ON CONFLICT (auth_user_id) DO NOTHING: souběh vytvoří právě jeden řádek
 * a existující řádek se nepřepíše. Hostovské řádky (auth_user_id NULL) se neslučují (F3).
 */
export async function ensureCustomer(
  tx: AnyTx,
  authUserId: string,
  email: string,
  name?: string | null,
): Promise<{ id: string }> {
  const [inserted] = await tx
    .insert(customers)
    .values({ authUserId, email: email.trim().toLowerCase(), name: name?.trim() || null })
    .onConflictDoNothing({ target: customers.authUserId })
    .returning({ id: customers.id });
  if (inserted) return inserted;
  const [existing] = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.authUserId, authUserId))
    .limit(1);
  if (!existing) throw new Error("customer row missing after upsert");
  return existing;
}

export async function findCustomerByAuthUser(
  db: AnyDb,
  authUserId: string,
): Promise<CustomerAccount | null> {
  const [row] = await db
    .select({ id: customers.id, email: customers.email, name: customers.name })
    .from(customers)
    .where(eq(customers.authUserId, authUserId))
    .limit(1);
  return row ?? null;
}

/** Odpojí zákaznický profil od auth účtu (řádek a objednávky zůstanou). Vrací, zda něco odpojil. */
export async function detachCustomer(tx: AnyTx, authUserId: string): Promise<boolean> {
  const rows = await tx
    .update(customers)
    .set({ authUserId: null })
    .where(eq(customers.authUserId, authUserId))
    .returning({ id: customers.id });
  return rows.length > 0;
}
