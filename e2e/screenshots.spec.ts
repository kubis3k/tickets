import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test, type Page } from "@playwright/test";
import { cs } from "../lib/i18n/cs";

// Screenshoty pro PR (fáze UI). Spouští se jen vědomě: SCREENSHOTS=1.
test.skip(process.env.SCREENSHOTS !== "1", "SCREENSHOTS=1 zapíná focení obrazovek");

// Povolen jen localhost (nepotřebuje DB env, na rozdíl od helpers/env).
test.beforeAll(({}, info) => {
  const base = info.project.use.baseURL ?? "";
  const host = new URL(base).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error("Screenshoty jen proti localhost.");
  }
});

const viewports = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];

type Shot = { name: string; path: string; mode: "full" | "viewport" | "element"; selector?: string };

const shots: Shot[] = [
  { name: "home", path: "/", mode: "full" },
  { name: "login", path: "/login", mode: "full" },
  { name: "login-error", path: "/login?error=expired", mode: "full" },
  { name: "ucet-login", path: "/ucet/prihlaseni", mode: "full" },
  { name: "ucet-register", path: "/ucet/registrace", mode: "full" },
  { name: "ucet-forgot", path: "/ucet/zapomenute-heslo", mode: "full" },
  { name: "admin", path: "/_dev/ui/admin", mode: "viewport" },
  { name: "terms", path: "/obchodni-podminky", mode: "viewport" },
  { name: "scan", path: "/_dev/ui/scan", mode: "full" },
  { name: "dev-ui", path: "/_dev/ui", mode: "full" },
];

async function prepare(page: Page) {
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

for (const vp of viewports) {
  test.describe(`viewport ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });
    const dir = join("docs", "phases", "ui-screens", vp.name);
    test.beforeAll(() => mkdirSync(dir, { recursive: true }));

    for (const s of shots) {
      test(s.name, async ({ page }) => {
        await page.goto(s.path, { waitUntil: "networkidle" });
        await prepare(page);
        const file = join(dir, `${s.name}.png`);
        if (s.mode === "element") {
          await page.locator(s.selector!).screenshot({ path: file });
        } else {
          await page.screenshot({ path: file, fullPage: s.mode === "full" });
        }
      });
    }

    // Skutečný stav /login po odeslání odkazu (akce vrací vždy stejnou odpověď).
    test("check-email", async ({ page }) => {
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.locator("#ml-email").fill("jana@example.com");
      await page.getByRole("button", { name: cs.auth.sendMagicLink }).click();
      await page.getByTestId("check-email").waitFor();
      await prepare(page);
      await page.screenshot({ path: join(dir, "check-email.png"), fullPage: true });
    });

    if (vp.name === "390") {
      test("admin-more", async ({ page }) => {
        await page.goto("/_dev/ui/admin", { waitUntil: "networkidle" });
        await prepare(page);
        await page.getByRole("button", { name: /Více/ }).click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(dir, "admin-more.png") });
      });
    }
  });
}

// Fáze 1: administrace akcí a karta Stripe z náhledů s fake daty (/_dev/ui/events, bez DB).
const phase1Shots: Shot[] = [
  { name: "events-list", path: "/_dev/ui/events?view=list", mode: "full" },
  { name: "events-list-drafts", path: "/_dev/ui/events?view=list&tab=drafts", mode: "full" },
  { name: "event-overview", path: "/_dev/ui/events?view=overview", mode: "full" },
  { name: "event-details", path: "/_dev/ui/events?view=details", mode: "full" },
  { name: "event-tickets", path: "/_dev/ui/events?view=tickets", mode: "full" },
  { name: "event-settings", path: "/_dev/ui/events?view=settings", mode: "full" },
  { name: "event-review", path: "/_dev/ui/events?view=review", mode: "full" },
  { name: "event-review-ready", path: "/_dev/ui/events?view=review-ready", mode: "full" },
  { name: "stripe-none", path: "/_dev/ui/events?view=stripe&stripe=none", mode: "full" },
  { name: "stripe-incomplete", path: "/_dev/ui/events?view=stripe&stripe=incomplete", mode: "full" },
  { name: "stripe-pending", path: "/_dev/ui/events?view=stripe&stripe=pending", mode: "full" },
  { name: "stripe-active", path: "/_dev/ui/events?view=stripe&stripe=active", mode: "full" },
  { name: "stripe-restricted", path: "/_dev/ui/events?view=stripe&stripe=restricted", mode: "full" },
];

for (const vp of viewports) {
  test.describe(`phase1 viewport ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });
    // Dev server sleduje celý projekt a zápis PNG do repa mu spouští HMR reload rozfocené stránky.
    // `SCREENSHOTS_OUT` (složka mimo repo) tomu předejde, soubory se pak zkopírují do docs/.
    const dir = join(process.env.SCREENSHOTS_OUT ?? join("docs", "phases", "phase1-screens"), vp.name);
    test.beforeAll(() => mkdirSync(dir, { recursive: true }));

    // Bez JavaScriptu: náhledy jsou čistě serverově vykreslené a dev server s HMR jinak stránku
    // pořád přenačítá (screenshot by neproběhl). Overlay Next.js se bez JS nevykreslí.
    test.use({ javaScriptEnabled: false });

    for (const s of phase1Shots) {
      test(s.name, async ({ page }) => {
        await page.goto(s.path, { waitUntil: "load" });
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(dir, `${s.name}.png`), fullPage: s.mode === "full" });
      });
    }
  });
}
