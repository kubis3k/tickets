import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Invariant: každá stránka pod app/(admin)/admin/[orgSlug]/** volá requireOrgRoleBySlug jako
 * první příkaz a role odpovídají menu. Celé settings/** je jen pro ownera (staff ho nemá).
 */

const root = process.cwd();
const BASE = join(root, "app", "(admin)", "admin", "[orgSlug]");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const rel = (f: string) => relative(root, f).split("\\").join("/");
const all = walk(BASE);
const pages = all.filter((f) => /[\\/]page\.tsx$/.test(f));
const layouts = all.filter((f) => /[\\/]layout\.tsx$/.test(f));

/** První příkaz těla default exportu: `await requireOrgRoleBySlug(…, [roles])`. */
function firstGuard(text: string): { roles: string[] } | null {
  const m = /export default async function \w+\([^)]*\)[^{]*\{\s*(?:const\s+[^=]+=\s*)?await requireOrgRoleBySlug\(([^;]*)\);/s.exec(
    text,
  );
  if (!m) return null;
  const arr = /\[([^\]]*)\]/.exec(m[1] ?? "");
  if (!arr) return null;
  const roles = [...arr[1]!.matchAll(/"(\w+)"/g)].map((x) => x[1]!);
  return { roles };
}

describe("org admin: guardy stránek a layoutů", () => {
  it("najde očekávané stránky", () => {
    const names = pages.map((f) => rel(f).replace(/^app\/\(admin\)\/admin\/\[orgSlug\]\//, ""));
    for (const p of [
      "page.tsx",
      "events/page.tsx",
      "orders/page.tsx",
      "stats/page.tsx",
      "promoters/page.tsx",
      "marketing/page.tsx",
      "customers/page.tsx",
      "settlements/page.tsx",
      "settings/page.tsx",
      "settings/members/page.tsx",
      "settings/payments/page.tsx",
      "settings/contracts/page.tsx",
      "members/page.tsx",
    ]) {
      expect(names).toContain(p);
    }
  });

  it.each(pages.map((f) => [rel(f), f] as const))(
    "%s: první příkaz je await requireOrgRoleBySlug",
    (_name, file) => {
      const g = firstGuard(readFileSync(file, "utf8"));
      expect(g, "chybí guard jako první příkaz").not.toBeNull();
      expect(g!.roles.length).toBeGreaterThan(0);
    },
  );

  it.each(layouts.map((f) => [rel(f), f] as const))(
    "%s: layout má guard jako první příkaz",
    (_name, file) => {
      expect(firstGuard(readFileSync(file, "utf8"))).not.toBeNull();
    },
  );

  it("stránky mimo settings a legacy members mají role owner + staff (jako menu)", () => {
    const sectionPages = pages.filter((f) => !/[\\/](settings|members)[\\/]/.test(f));
    expect(sectionPages.length).toBeGreaterThanOrEqual(8);
    for (const f of sectionPages) {
      expect(firstGuard(readFileSync(f, "utf8"))?.roles, rel(f)).toEqual(["owner", "staff"]);
    }
  });

  it("settings/** (stránky i layout) jsou jen pro ownera", () => {
    const settingsFiles = all.filter(
      (f) => /[\\/]settings[\\/]/.test(f) && /[\\/](page|layout)\.tsx$/.test(f),
    );
    expect(settingsFiles.length).toBeGreaterThanOrEqual(3);
    for (const f of settingsFiles) {
      expect(firstGuard(readFileSync(f, "utf8"))?.roles, rel(f)).toEqual(["owner"]);
    }
  });

  it("legacy members/page.tsx: owner a redirect na settings/members", () => {
    const text = readFileSync(join(BASE, "members", "page.tsx"), "utf8");
    expect(firstGuard(text)?.roles).toEqual(["owner"]);
    expect(text).toContain("/settings/members");
    expect(text).toContain("redirect(");
  });
});

describe("org admin: povolené soubory", () => {
  // `route.ts` (refresh Stripe onboardingu) hlídá navíc test/static/guard-first.test.ts
  const ALLOWED = /^(page|layout|actions|actions\.test|route|loading|not-found|error)\.tsx?$/;

  it("pod [orgSlug] jsou jen page/layout/actions/loading/not-found/error", () => {
    const bad = all.filter((f) => !ALLOWED.test(rel(f).split("/").pop()!)).map(rel);
    expect(bad, "nový typ souboru musí dostat guard a být přidán do testu").toEqual([]);
  });
});

describe("platform admin: guardy stránek a layoutů", () => {
  const PLATFORM = join(root, "app", "(admin)", "admin", "platform");
  const files = walk(PLATFORM).filter((f) => /\/(page|layout)\.tsx$/.test(rel(f)));
  const firstPlatformGuard = (text: string): boolean =>
    /export default async function \w+\([^)]*\)[^{]*\{\s*(?:const\s+[^=]+=\s*)?await requirePlatformAdmin\(\);/s.test(
      text,
    );

  it("najde stránky a layout", () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it.each(files.map((f) => [rel(f), f] as const))(
    "%s: první příkaz je await requirePlatformAdmin()",
    (_name, file) => {
      expect(firstPlatformGuard(readFileSync(file, "utf8"))).toBe(true);
    },
  );
});
