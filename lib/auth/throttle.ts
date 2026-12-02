import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { authThrottle } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";

/** Druh akce + limit v okně. `kind` je součást hashovaného klíče. */
export type ThrottleDef = {
  readonly kind: string;
  readonly limit: number;
  readonly windowSec: number;
};
export type ThrottleRule = {
  readonly key: string;
  readonly limit: number;
  readonly windowSec: number;
};

/** Limity veřejných zákaznických auth akcí (plán ACC). */
export const THROTTLE = {
  /** odeslané e-maily (registrace, obnova, „účet existuje") na jednu adresu */
  mailMinute: { kind: "mail:1m", limit: 1, windowSec: 60 },
  mailHour: { kind: "mail:1h", limit: 5, windowSec: 3600 },
  /** odeslané e-maily z jedné IP */
  mailIp: { kind: "mail-ip:1h", limit: 20, windowSec: 3600 },
  loginEmail: { kind: "login:15m", limit: 10, windowSec: 900 },
  loginIp: { kind: "login-ip:15m", limit: 30, windowSec: 900 },
} as const satisfies Record<string, ThrottleDef>;

/** Nejdelší okno; starší řádky nemají vliv a mažou se. */
const MAX_WINDOW_SEC = Math.max(...Object.values(THROTTLE).map((d) => d.windowSec));
const PRUNE_PROBABILITY = 0.02;

/** sha256(kind + subjekt) v hex. Subjekt (e-mail / IP) se nikdy neukládá čitelně. */
export function throttleKey(kind: string, subject: string): string {
  return createHash("sha256").update(`${kind}\n${subject.trim().toLowerCase()}`).digest("hex");
}

export function rule(def: ThrottleDef, subject: string): ThrottleRule {
  return { key: throttleKey(def.kind, subject), limit: def.limit, windowSec: def.windowSec };
}

/**
 * Jeden atomický upsert: nový klíč = 1, v okně +1 (zastropeno na limit + 1), po okně reset na 1.
 * Vrací true, když je pokus v limitu. Žádné „přečti, spočítej, zapiš" v aplikaci.
 */
export async function hit(
  db: AnyDb,
  key: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const expired = sql`${authThrottle.windowStart} <= now() - make_interval(secs => ${windowSec})`;
  const [row] = await db
    .insert(authThrottle)
    .values({ key, windowStart: sql`now()`, count: 1 })
    .onConflictDoUpdate({
      target: authThrottle.key,
      set: {
        windowStart: sql`CASE WHEN ${expired} THEN now() ELSE ${authThrottle.windowStart} END`,
        count: sql`CASE WHEN ${expired} THEN 1 ELSE LEAST(${authThrottle.count} + 1, ${limit + 1}) END`,
      },
    })
    .returning({ count: authThrottle.count });
  return row !== undefined && row.count <= limit;
}

/**
 * Projde pravidla v pořadí a zastaví na prvním vyčerpaném (další se nepočítají).
 * Občas smaže prošlé řádky (`random` jen kvůli testům).
 */
export async function hitAll(
  db: AnyDb,
  rules: readonly ThrottleRule[],
  random: () => number = Math.random,
): Promise<boolean> {
  if (random() < PRUNE_PROBABILITY) {
    try {
      await pruneThrottle(db);
    } catch {
      // údržba nesmí shodit požadavek
    }
  }
  for (const r of rules) {
    if (!(await hit(db, r.key, r.limit, r.windowSec))) return false;
  }
  return true;
}

/** Smaže řádky, jejichž okno skončilo před nejdelším oknem (už nic neomezují). */
export async function pruneThrottle(db: AnyDb): Promise<void> {
  await db
    .delete(authThrottle)
    .where(sql`${authThrottle.windowStart} < now() - make_interval(secs => ${MAX_WINDOW_SEC})`);
}

/** IP klienta z hlaviček proxy (Vercel nastavuje x-real-ip). Nikdy se neloguje. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const first = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first ? first : "unknown";
}
