import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db/pglite";
import { deleteStalePendingAccount, findAuthAccountByEmail } from "./accounts";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.client.close();
});

const NOW = Date.parse("2026-12-02T10:00:00Z");
const DAY = 86_400_000;
const cutoff = new Date(NOW - 7 * DAY);

async function account(opts: {
  confirmed?: boolean;
  ageDays: number;
  team?: boolean;
  customer?: boolean;
}) {
  const id = crypto.randomUUID();
  const mail = `${id}@x.cz`;
  await t.db.execute(sql`INSERT INTO auth.users (id, email, email_confirmed_at, created_at)
    VALUES (${id}, ${mail}, ${opts.confirmed ? sql`now()` : null}, ${new Date(NOW - opts.ageDays * DAY).toISOString()}::timestamptz)`);
  if (opts.team) await t.db.execute(sql`INSERT INTO users (id, email) VALUES (${id}, ${mail})`);
  if (opts.customer) {
    await t.db.execute(sql`INSERT INTO customers (auth_user_id, email) VALUES (${id}, ${mail})`);
  }
  return { id, mail };
}

const exists = async (id: string) =>
  (await t.db.execute(sql`SELECT 1 FROM auth.users WHERE id = ${id}`)).rows.length === 1;

describe("deleteStalePendingAccount (jeden atomický DELETE)", () => {
  it("smaže nepotvrzený účet starší 7 dní bez users/customers", async () => {
    const a = await account({ ageDays: 8 });
    expect(await deleteStalePendingAccount(t.db, a.id, cutoff)).toBe(true);
    expect(await exists(a.id)).toBe(false);
  });

  it("nesmaže potvrzený účet, účet s users, s customers ani mladší než 7 dní", async () => {
    const cases = [
      await account({ ageDays: 30, confirmed: true }),
      await account({ ageDays: 30, team: true }),
      await account({ ageDays: 30, customer: true }),
      await account({ ageDays: 6 }),
    ];
    for (const a of cases) {
      expect(await deleteStalePendingAccount(t.db, a.id, cutoff)).toBe(false);
      expect(await exists(a.id)).toBe(true);
    }
  });

  it("souběh: potvrzení mezi čtením a mazáním účet ochrání", async () => {
    const a = await account({ ageDays: 30 });
    const read = await findAuthAccountByEmail(t.db, a.mail);
    expect(read?.confirmed).toBe(false);
    await t.db.execute(sql`UPDATE auth.users SET email_confirmed_at = now() WHERE id = ${a.id}`);
    await t.db.execute(sql`INSERT INTO users (id, email) VALUES (${a.id}, ${a.mail})`);
    expect(await deleteStalePendingAccount(t.db, a.id, cutoff)).toBe(false);
    expect(await exists(a.id)).toBe(true);
    const team = await t.db.execute(sql`SELECT 1 FROM users WHERE id = ${a.id}`);
    expect(team.rows).toHaveLength(1);
  });
});
