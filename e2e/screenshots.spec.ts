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
