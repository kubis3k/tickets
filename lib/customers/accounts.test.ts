import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { customers } from "@/lib/db/schema";
import { createTestDb } from "@/test/db/pglite";
import { detachCustomer, ensureCustomer, findCustomerByAuthUser } from "./accounts";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.client.close();
});

async function authUser(email: string): Promise<string> {
  const id = crypto.randomUUID();
  await t.db.execute(sql`INSERT INTO auth.users (id, email) VALUES (${id}, ${email})`);
  return id;
}

describe("ensureCustomer", () => {
  it("souběžná volání pro stejného auth uživatele → právě 1 řádek", async () => {
    const id = await authUser("soubeh@x.cz");
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        t.db.transaction((tx) => ensureCustomer(tx, id, "soubeh@x.cz", "Jan")),
      ),
    );
    const rows = await t.db.select().from(customers).where(eq(customers.authUserId, id));
    expect(rows).toHaveLength(1);
    expect(new Set(results.map((r) => r.id))).toEqual(new Set([rows[0]!.id]));
    expect(rows[0]).toMatchObject({ email: "soubeh@x.cz", name: "Jan", marketingConsent: false });
  });

  it("e-mail se uloží lower-case, existující řádek se nepřepíše", async () => {
    const id = await authUser("velka@x.cz");
    const first = await ensureCustomer(t.db, id, "Velka@X.cz", "Prvni");
    const second = await ensureCustomer(t.db, id, "jiny@x.cz", "Druhy");
    expect(second.id).toBe(first.id);
    const [row] = await t.db.select().from(customers).where(eq(customers.id, first.id));
    expect(row).toMatchObject({ email: "velka@x.cz", name: "Prvni" });
  });

  it("neslučuje hostovský řádek se stejným e-mailem (F3)", async () => {
    await t.db.insert(customers).values({ email: "host@x.cz" });
    const id = await authUser("host@x.cz");
    const created = await ensureCustomer(t.db, id, "host@x.cz");
    const rows = await t.db.select().from(customers).where(eq(customers.email, "host@x.cz"));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.authUserId === null)?.id).not.toBe(created.id);
  });
});

describe("findCustomerByAuthUser / detachCustomer", () => {
  it("najde řádek, po odpojení už ne a řádek zůstane bez auth_user_id", async () => {
    const id = await authUser("odpojit@x.cz");
    const { id: customerId } = await ensureCustomer(t.db, id, "odpojit@x.cz", "Ola");
    expect(await findCustomerByAuthUser(t.db, id)).toMatchObject({
      id: customerId,
      email: "odpojit@x.cz",
      name: "Ola",
    });
    expect(await detachCustomer(t.db, id)).toBe(true);
    expect(await findCustomerByAuthUser(t.db, id)).toBeNull();
    const [row] = await t.db.select().from(customers).where(eq(customers.id, customerId));
    expect(row?.authUserId).toBeNull();
    expect(await detachCustomer(t.db, id)).toBe(false);
  });
});
