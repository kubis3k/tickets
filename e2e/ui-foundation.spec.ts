import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { brand } from "../lib/config/brand";
import { featuredEvents } from "../lib/config/featured-events";
import { cs } from "../lib/i18n/cs";
import { adminCredentials, e2eBaseUrl } from "./helpers/env";
import { extractInvitePath, waitForOutboxMessage } from "./helpers/outbox";

// UI fáze: nepotřebuje DB (kromě samostatného describe níže). Jen vědomě a jen localhost.
test.skip(process.env.E2E !== "1", "E2E=1 zapíná e2e testy");

test.beforeAll(({}, info) => {
  const host = new URL(info.project.use.baseURL ?? "").hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error("UI e2e jen proti localhost.");
  }
});

test.describe("storefront a právní stránky", () => {
  test("/ má hlavičku s logem a Přihlásit", async ({ page }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    const header = page.locator("header").first();
    await expect(header.getByRole("link", { name: cs.customer.headerLogin })).toBeVisible();
    await expect(header.getByRole("link", { name: brand.name })).toBeVisible();
    await expect(header.getByRole("link", { name: cs.storefront.findEvent })).toBeVisible();
  });

  test("/ má hero a sekci #akce", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: cs.storefront.home.title })).toBeVisible();
    await expect(page.locator("section#akce")).toBeVisible();
  });

  test("/ ukazuje doporučenou akci s plakátem a štítkem předprodeje", async ({ page }) => {
    await page.goto("/");
    const ev = featuredEvents[0]!;
    await expect(page.getByRole("img", { name: ev.posterAlt }).first()).toBeVisible();
    const section = page.locator("section#akce");
    await expect(section.getByRole("img", { name: ev.posterAlt })).toBeVisible();
    await expect(section.getByText(cs.storefront.home.featured.presaleSoon)).toBeVisible();
    await expect(section.getByRole("link", { name: cs.storefront.home.featured.presaleSoon })).toHaveCount(0);
    await expect(section.getByText(cs.storefront.home.emptyTitle)).toHaveCount(0);
  });

  test("všechny odkazy v patičce vedou na 200 (mimo mailto)", async ({ page, request }) => {
    await page.goto("/");
    const hrefs = await page
      .getByRole("navigation", { name: cs.storefront.footerNav })
      .locator("a")
      .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    for (const href of hrefs.filter((h) => !h.startsWith("mailto:"))) {
      const res = await request.get(href);
      expect(res.status(), href).toBe(200);
    }
  });

  for (const path of ["/obchodni-podminky", "/ochrana-udaju", "/cookies"]) {
    test(`${path} ukazuje verzi nebo štítek Návrh`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
      expect(/Verze \S+|Návrh/.test(text)).toBe(true);
    });
  }

  test("/cookies neobsahuje interní část pro vývoj", async ({ page }) => {
    await page.goto("/cookies");
    await expect(page.locator("main")).not.toContainText(/pro vývoj/i);
  });
});

test.describe("přihlášení", () => {
  const cases: Array<[string, keyof typeof cs.auth.errors]> = [
    ["expired", "expired"],
    ["callback", "callback"],
    ["no_account", "no_account"],
    ["xyz", "callback"],
  ];
  for (const [param, code] of cases) {
    test(`/login?error=${param} ukáže hlášku ${code}`, async ({ page }) => {
      await page.goto(`/login?error=${param}`);
      const alert = page.getByRole("alert").filter({ hasText: cs.auth.errors[code].text });
      await expect(alert).toBeVisible();
      if (param === "xyz") await expect(page.locator("body")).not.toContainText("xyz");
    });
  }

  test("výchozí stav: e-mail viditelný, heslo skryté; tlačítko heslo ukáže", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("#ml-email")).toBeVisible();
    await expect(page.locator("#pw-password")).toHaveCount(0);
    await page.getByRole("button", { name: cs.auth.usePassword }).click();
    await expect(page.locator("#pw-password")).toBeVisible();
  });

  test("odeslání odkazu ukáže Zkontroluj e-mail s adresou a neaktivním Poslat znovu", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator("#ml-email").fill("jana@example.com");
    await page.getByRole("button", { name: cs.auth.sendMagicLink }).click();
    const box = page.getByTestId("check-email");
    await expect(box.getByRole("heading", { name: cs.auth.checkEmail.title })).toBeVisible();
    await expect(box).toContainText("jana@example.com");
    await expect(box.getByRole("button", { name: cs.auth.checkEmail.resend })).toBeDisabled();
  });
});

test.describe("admin menu (náhled /_dev/ui/admin)", () => {
  test("desktop 1440: menu má 10 položek", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/_dev/ui/admin");
    const items = page.getByRole("navigation", { name: cs.admin.mainNavLabel }).locator("a");
    await expect(items).toHaveCount(10);
  });

  test("mobil 390: spodní lišta 5 položek, Více otevře zbytek", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/_dev/ui/admin");
    const bar = page.getByRole("navigation", { name: cs.admin.mobileNavLabel });
    await expect(bar.locator("a, button")).toHaveCount(5);
    await bar.getByRole("button", { name: cs.admin.more }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (const k of ["stats", "promoters", "marketing", "customers", "settlements", "settings"] as const) {
      await expect(dialog.getByRole("link", { name: cs.admin.nav[k] })).toBeVisible();
    }
  });
});

test.describe("admin přehled (náhled /_dev/ui/admin)", () => {
  test("desktop 1440: karta uživatele, Aktivní firma, hlavička a 4 KPI", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/_dev/ui/admin");
    const aside = page.locator("aside");
    await expect(aside.getByText(cs.admin.roles.owner)).toBeVisible();
    await expect(aside.getByRole("button", { name: new RegExp(cs.admin.activeOrg) })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: cs.admin.nav.overview })).toBeVisible();
    await expect(page.locator('[data-slot="dashboard-kpi"]')).toHaveCount(4);
  });

  test("segmentový přepínač období mění aktivní volbu", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/_dev/ui/admin");
    const group = page.getByRole("radiogroup", { name: cs.admin.dashboard.periodLabel });
    await group.getByRole("radio", { name: cs.admin.dashboard.periods.week }).click();
    await expect(group.getByRole("radio", { name: cs.admin.dashboard.periods.week })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(group.getByRole("radio", { name: cs.admin.dashboard.periods.month })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  test("mobil 390: bez vodorovného posunu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/_dev/ui/admin");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("komponenty akcí (/_dev/ui)", () => {
  test("bento, karusel a filtr se vykreslí, filtr je neaktivní", async ({ page }) => {
    await page.goto("/_dev/ui");
    await expect(page.locator('[data-slot="event-bento-card"]')).toHaveCount(5);
    await expect(page.getByRole("button", { name: cs.storefront.events.next })).toBeVisible();
    await expect(
      page.locator("section[data-slot=\"event-carousel\"]").getByText(cs.storefront.events.soldOut),
    ).toBeVisible();
    const filter = page.getByRole("group", { name: cs.storefront.events.filterLabel });
    for (const b of await filter.getByRole("button").all()) {
      await expect(b).toHaveAttribute("aria-disabled", "true");
    }
  });
});

test.describe("scanner náhled", () => {
  test("/_dev/ui/scan: tmavé pozadí a text Online/Offline", async ({ page }) => {
    await page.goto("/_dev/ui/scan");
    await expect(page.getByRole("status").filter({ hasText: /Online|Offline/ })).toBeVisible();
    const bg = await page
      .locator("div.bg-night")
      .first()
      .evaluate((e) => getComputedStyle(e).backgroundColor);
    const [r = 255, g = 255, b = 255] = (bg.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    expect((r + g + b) / 3).toBeLessThan(80);
  });
});

function hasDbEnv(): boolean {
  try {
    adminCredentials();
    return true;
  } catch {
    return false;
  }
}

test.describe("admin sekce po přihlášení ownera", () => {
  test.skip(!hasDbEnv(), "potřebuje testovací Supabase (DB env a platform admin)");

  test("placeholder sekce ukazují Přijde ve fázi, ne 404", async ({ page, browser }) => {
    const stamp = Date.now();
    const slug = `e2e-ui-${stamp}`;
    const ownerEmail = `e2e+ui${stamp}@example.com`;
    const ownerPassword = `${randomBytes(18).toString("base64url")}-Aa1!`;
    const { email, password } = adminCredentials();

    await page.goto("/login");
    await page.getByRole("button", { name: cs.auth.usePassword }).click();
    await page.locator("#pw-email").fill(email);
    await page.locator("#pw-password").fill(password);
    await page.getByRole("button", { name: cs.auth.signIn }).click();
    await page.waitForURL(/\/admin/);
    await page.goto("/admin/platform/organizations/new");
    await page.locator("#org-slug").fill(slug);
    await page.locator("#org-name").fill(`E2E UI ${stamp}`);
    await page.getByRole("button", { name: cs.platform.create }).click();
    await page.waitForURL(/\/admin\/platform\/organizations\/[0-9a-f-]{36}$/);
    await page.locator("#invite-email").fill(ownerEmail);
    await page.locator("#invite-role").selectOption("owner");
    await page.getByRole("button", { name: cs.platform.invite, exact: true }).click();
    const invitePath = extractInvitePath(await waitForOutboxMessage(ownerEmail));

    const ctx = await browser.newContext({ baseURL: e2eBaseUrl() });
    try {
      const owner = await ctx.newPage();
      await owner.goto(invitePath);
      await owner.locator("#invite-password").fill(ownerPassword);
      await owner.getByRole("button", { name: cs.invitations.createAndAccept }).click();
      await owner.waitForURL(`**/admin/${slug}`);
      for (const section of [
        "events",
        "orders",
        "stats",
        "promoters",
        "marketing",
        "customers",
        "settlements",
      ]) {
        const res = await owner.goto(`/admin/${slug}/${section}`);
        expect(res?.status(), section).toBe(200);
        await expect(owner.getByText(/přijde ve fázi/i).first(), section).toBeVisible();
      }
    } finally {
      await ctx.close();
    }
  });
});
