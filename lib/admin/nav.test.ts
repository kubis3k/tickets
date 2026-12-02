import { describe, expect, it } from "vitest";
import {
  isActive,
  MOBILE_BAR_SIZE,
  mobileNav,
  navForRole,
  ORG_NAV,
  orgNavHref,
  PLATFORM_NAV,
  resolveNavEntries,
} from "./nav";

const keys = (role: Parameters<typeof navForRole>[0]) => navForRole(role).map((i) => i.key);

describe("navForRole", () => {
  it("owner a platform_admin vidí všech 10 položek včetně Nastavení", () => {
    expect(keys("owner")).toHaveLength(10);
    expect(keys("owner")).toContain("settings");
    expect(keys("platform_admin")).toEqual(keys("owner"));
  });

  it("staff nevidí Nastavení, ostatní ano", () => {
    expect(keys("staff")).not.toContain("settings");
    expect(keys("staff")).toHaveLength(9);
    expect(keys("staff")).toContain("scanner");
  });

  it("door nevidí nic", () => {
    expect(keys("door")).toEqual([]);
  });

  it("pořadí odpovídá specifikaci", () => {
    expect(keys("owner")).toEqual([
      "overview",
      "events",
      "orders",
      "stats",
      "scanner",
      "promoters",
      "marketing",
      "customers",
      "settlements",
      "settings",
    ]);
  });

  it("Nastavení je jediná položka jen pro ownera", () => {
    const ownerOnly = ORG_NAV.filter((i) => !i.roles.includes("staff")).map((i) => i.key);
    expect(ownerOnly).toEqual(["settings"]);
  });
});

describe("hrefy a fáze", () => {
  const byKey = (k: string) => {
    const item = ORG_NAV.find((i) => i.key === k);
    if (!item) throw new Error(k);
    return item;
  };

  it("Scanner vede na absolutní /scan, ne pod organizaci", () => {
    expect(orgNavHref(byKey("scanner"), "acme")).toBe("/scan");
  });

  it("ostatní položky jsou pod /admin/{slug}", () => {
    expect(orgNavHref(byKey("overview"), "acme")).toBe("/admin/acme");
    expect(orgNavHref(byKey("events"), "acme")).toBe("/admin/acme/events");
    expect(orgNavHref(byKey("settings"), "acme")).toBe("/admin/acme/settings");
  });

  it("fáze položek", () => {
    const phases = Object.fromEntries(ORG_NAV.map((i) => [i.key, i.phase]));
    expect(phases).toEqual({
      overview: 0,
      events: 1,
      orders: 2,
      stats: 6,
      scanner: 4,
      promoters: 5,
      marketing: 5,
      customers: 6,
      settlements: 6,
      settings: 0,
    });
  });
});

describe("mobilní spodní lišta", () => {
  it("má přesně 5 prvků: Přehled, Události, Objednávky, Scanner + Více", () => {
    const { primary, more } = mobileNav(navForRole("owner"));
    expect(primary.map((i) => i.key)).toEqual(["overview", "events", "orders", "scanner"]);
    expect(more.length).toBeGreaterThan(0);
    expect(primary.length + 1).toBe(MOBILE_BAR_SIZE);
  });

  it("Více obsahuje zbytek; staff bez Nastavení", () => {
    expect(mobileNav(navForRole("staff")).more.map((i) => i.key)).toEqual([
      "stats",
      "promoters",
      "marketing",
      "customers",
      "settlements",
    ]);
    expect(mobileNav(navForRole("owner")).more.map((i) => i.key)).toContain("settings");
  });
});

describe("isActive", () => {
  it("přesná shoda i pod-cesta", () => {
    expect(isActive("/admin/a/events", "/admin/a/events")).toBe(true);
    expect(isActive("/admin/a/events/123", "/admin/a/events")).toBe(true);
    expect(isActive("/admin/a/settings/members", "/admin/a/settings")).toBe(true);
  });

  it("prefix musí končit na hranici segmentu", () => {
    expect(isActive("/admin/a/events-old", "/admin/a/events")).toBe(false);
  });

  it("exact: Přehled nesvítí na podstránkách", () => {
    expect(isActive("/admin/a", "/admin/a", { exact: true })).toBe(true);
    expect(isActive("/admin/a/events", "/admin/a", { exact: true })).toBe(false);
    expect(isActive("/admin/a/", "/admin/a", { exact: true })).toBe(true);
  });

  it("v adminu nikdy není aktivní Scanner", () => {
    const active = resolveNavEntries({ mode: "org", slug: "a", role: "owner" }, "/scan")
      .filter((e) => e.active)
      .map((e) => e.key);
    expect(active).toEqual([]);
  });

  it("resolveNavEntries označí jen jednu položku", () => {
    const entries = resolveNavEntries(
      { mode: "org", slug: "a", role: "owner" },
      "/admin/a/settings/members",
    );
    expect(entries.filter((e) => e.active).map((e) => e.key)).toEqual(["settings"]);
  });
});

describe("platform menu", () => {
  it("Organizace a Uživatelé", () => {
    expect(PLATFORM_NAV.map((i) => [i.key, i.href])).toEqual([
      ["organizations", "/admin/platform"],
      ["users", "/admin/platform/users"],
    ]);
  });

  it("Organizace je aktivní i na detailu organizace, ne na Uživatelích", () => {
    const at = (p: string) =>
      resolveNavEntries({ mode: "platform" }, p)
        .filter((e) => e.active)
        .map((e) => e.key);
    expect(at("/admin/platform")).toEqual(["organizations"]);
    expect(at("/admin/platform/organizations/abc")).toEqual(["organizations"]);
    expect(at("/admin/platform/organizations/new")).toEqual(["organizations"]);
    expect(at("/admin/platform/users")).toEqual(["users"]);
  });
});
