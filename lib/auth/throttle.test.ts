import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authThrottle } from "@/lib/db/schema";
import { createTestDb } from "@/test/db/pglite";
import {
  THROTTLE,
  clientIp,
  hit,
  hitAll,
  pruneThrottle,
  throttleKey,
  type ThrottleRule,
} from "./throttle";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.client.close();
});

const uniq = () => `k-${crypto.randomUUID()}`;

describe("throttleKey", () => {
  it("je sha256 hex, bez čitelného e-mailu, case/whitespace-insensitive, oddělí druh akce", () => {
    const a = throttleKey("mail:1h", "Jan@Example.cz");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("jan");
    expect(throttleKey("mail:1h", "  jan@example.cz ")).toBe(a);
    expect(throttleKey("login:15m", "jan@example.cz")).not.toBe(a);
  });
});

describe("hit", () => {
  it("50 souběžných při limitu 5 → přesně 5 true", async () => {
    const key = uniq();
    const results = await Promise.all(
      Array.from({ length: 50 }, () => hit(t.db, key, 5, 3600)),
    );
    expect(results.filter(Boolean)).toHaveLength(5);
    const [row] = await t.db.select().from(authThrottle).where(eq(authThrottle.key, key));
    // počítadlo je zastropené (limit + 1), neroste donekonečna
    expect(row?.count).toBe(6);
  });

  it("po vypršení okna se počítadlo resetuje", async () => {
    const key = uniq();
    expect(await hit(t.db, key, 1, 60)).toBe(true);
    expect(await hit(t.db, key, 1, 60)).toBe(false);
    await t.db
      .update(authThrottle)
      .set({ windowStart: sql`now() - interval '61 seconds'` })
      .where(eq(authThrottle.key, key));
    expect(await hit(t.db, key, 1, 60)).toBe(true);
    expect(await hit(t.db, key, 1, 60)).toBe(false);
  });

  it("v okně se nové okno nezakládá (window_start drží)", async () => {
    const key = uniq();
    await hit(t.db, key, 3, 60);
    await t.db
      .update(authThrottle)
      .set({ windowStart: sql`now() - interval '30 seconds'` })
      .where(eq(authThrottle.key, key));
    expect(await hit(t.db, key, 3, 60)).toBe(true);
    expect(await hit(t.db, key, 3, 60)).toBe(true);
    expect(await hit(t.db, key, 3, 60)).toBe(false);
  });
});

describe("hitAll", () => {
  const rules = (a: ThrottleRule, b: ThrottleRule) => [a, b];

  it("zastaví na prvním vyčerpaném pravidle a další nepočítá", async () => {
    const first: ThrottleRule = { key: uniq(), limit: 1, windowSec: 60 };
    const second: ThrottleRule = { key: uniq(), limit: 10, windowSec: 60 };
    expect(await hitAll(t.db, rules(first, second), () => 1)).toBe(true);
    expect(await hitAll(t.db, rules(first, second), () => 1)).toBe(false);
    const [row] = await t.db
      .select()
      .from(authThrottle)
      .where(eq(authThrottle.key, second.key));
    expect(row?.count).toBe(1);
  });

  it("prázdný seznam projde", async () => {
    expect(await hitAll(t.db, [], () => 1)).toBe(true);
  });
});

describe("pruneThrottle", () => {
  it("smaže jen řádky starší než nejdelší okno", async () => {
    const old = uniq();
    const fresh = uniq();
    await hit(t.db, old, 5, 60);
    await hit(t.db, fresh, 5, 60);
    await t.db
      .update(authThrottle)
      .set({ windowStart: sql`now() - interval '2 hours'` })
      .where(eq(authThrottle.key, old));
    await pruneThrottle(t.db);
    const keys = (await t.db.select({ key: authThrottle.key }).from(authThrottle)).map((r) => r.key);
    expect(keys).not.toContain(old);
    expect(keys).toContain(fresh);
  });
});

describe("THROTTLE pravidla podle plánu", () => {
  it("limity e-mailů a loginu", () => {
    expect(THROTTLE.mailMinute).toMatchObject({ limit: 1, windowSec: 60 });
    expect(THROTTLE.mailHour).toMatchObject({ limit: 5, windowSec: 3600 });
    expect(THROTTLE.mailIp).toMatchObject({ limit: 20, windowSec: 3600 });
    expect(THROTTLE.loginEmail).toMatchObject({ limit: 10, windowSec: 900 });
    expect(THROTTLE.loginIp).toMatchObject({ limit: 30, windowSec: 900 });
  });
});

describe("clientIp", () => {
  it("x-real-ip má přednost, jinak 1. hodnota x-forwarded-for, jinak unknown", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe(
      "1.2.3.4",
    );
    expect(clientIp(new Headers({ "x-forwarded-for": " 5.6.7.8 , 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
    expect(clientIp(new Headers({ "x-forwarded-for": " , " }))).toBe("unknown");
  });
});
