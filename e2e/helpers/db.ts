import postgres from "postgres";
import { assertLocalE2e } from "./env";

/**
 * Fixtury přímo v testovací DB (jen e2e proti localhostu s testovací Supabase). Stripe se v e2e
 * nevolá, stav účtu se proto nastaví zápisem. Connection string se nikdy nevypisuje.
 */
export async function withE2eDb<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  assertLocalE2e();
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Chybí DIRECT_URL nebo DATABASE_URL pro e2e fixturu");
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Organizace s napojeným Stripe (fixtura) a vyplněnými fakturačními údaji, které jinak zadává platform admin. */
export async function markOrgReadyForPublishing(slug: string, invoicePrefix: string): Promise<void> {
  await withE2eDb(async (sql) => {
    const rows = await sql`
      UPDATE organizations
      SET stripe_charges_enabled = true,
          stripe_payouts_enabled = true,
          stripe_details_submitted = true,
          legal_name = 'E2E Pořadatel s.r.o.',
          ico = '12345678',
          street = 'Testovací 1',
          city = 'Praha',
          zip = '11000',
          invoice_prefix = ${invoicePrefix}
      WHERE slug = ${slug}
      RETURNING id`;
    if (rows.length !== 1) throw new Error("E2E fixtura: organizace nenalezena");
  });
}
