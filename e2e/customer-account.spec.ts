import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { brand } from "../lib/config/brand";
import { cs } from "../lib/i18n/cs";
import { adminCredentials, assertLocalE2e } from "./helpers/env";
import { extractCustomerLinkPath, waitForOutboxMessageWhere } from "./helpers/outbox";

test.skip(process.env.E2E !== "1", "E2E=1 zapíná e2e testy");

test.beforeAll(({}, info) => {
  const host = new URL(info.project.use.baseURL ?? "").hostname;
  if (host !== "localhost" && host !== "127.0.0.1") throw new Error("e2e jen proti localhost.");
});

const t = cs.customer;

test.describe("zákaznický účet bez DB", () => {
  test("chyba registrace zachová vyplněná pole a označí neplatné", async ({ page }) => {
    await page.goto("/ucet/registrace");
    await page.getByLabel(t.name).fill("Jan");
    await page.getByLabel(t.email).fill("jan@example.com");
    // souhlas obejde HTML validaci jen přes odebrání required → server vrátí chybu
    await page.locator("#r-terms").evaluate((el) => el.removeAttribute("required"));
    await page.getByRole("button", { name: t.register }).click();
    const alert = page.locator("main").getByRole("alert");
    await expect(alert).toHaveText(t.errors.invalidRegister);
    await expect(alert).toBeFocused();
    await expect(page.getByLabel(t.name)).toHaveValue("Jan");
    await expect(page.getByLabel(t.email)).toHaveValue("jan@example.com");
    await expect(page.locator("#r-terms")).toHaveAttribute("aria-invalid", "true");
  });

  test("přihlášení a registrace se vykreslí", async ({ page }) => {
    expect((await page.goto("/ucet/prihlaseni"))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: t.loginTitle })).toBeVisible();
    await expect(page.getByLabel(t.email)).toBeVisible();
    await expect(page.getByLabel(t.password)).toBeVisible();
    await expect(page.getByRole("link", { name: t.registerLink })).toHaveAttribute(
      "href",
      "/ucet/registrace",
    );

    expect((await page.goto("/ucet/registrace"))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: t.registerTitle })).toBeVisible();
    await expect(page.getByRole("link", { name: t.termsLink })).toHaveAttribute(
      "href",
      "/obchodni-podminky",
    );
  });

  test("/ucet bez session → /ucet/prihlaseni, /moje-vstupenky → /ucet", async ({ page }) => {
    await page.goto("/ucet");
    await expect(page).toHaveURL(/\/ucet\/prihlaseni$/);
    await page.goto("/ucet/nove-heslo");
    await expect(page).toHaveURL(/\/ucet\/prihlaseni\?next=%2Fucet%2Fnove-heslo$/);
    await page.goto("/moje-vstupenky");
    await expect(page).toHaveURL(/\/ucet\/prihlaseni$/);
  });

  test("odkaz s podvrženým typem nebo cílem vede na přihlášení s hláškou", async ({ page }) => {
    await page.goto("/ucet/potvrzeni?token_hash=x&type=magiclink");
    await expect(page).toHaveURL(/\/ucet\/prihlaseni\?error=expired$/);
    await expect(page.locator("main").getByRole("alert")).toHaveText(t.errors.expired);
    // cíl mimo /ucet: přesměrování přímo ze serveru (bez stránky s tlačítkem)
    const res = await page.request.get("/ucet/potvrzeni?token_hash=x&type=signup&next=/admin", {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/ucet\/prihlaseni\?error=expired$/);
  });

  test("hlavička: Přihlásit vede na přihlášení zákazníka", async ({ page }) => {
    await page.goto("/");
    const link = page.locator("header").getByRole("link", { name: t.headerLogin });
    await expect(link).toHaveAttribute("href", "/ucet/prihlaseni");
    await expect(page.locator("header").getByRole("link", { name: brand.name })).toBeVisible();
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

test.describe("zákaznický účet s testovací Supabase", () => {
  test.skip(!hasDbEnv(), "potřebuje testovací Supabase (DB env)");

  test("registrace → potvrzení → účet → odhlášení → obnova hesla → přihlášení; /admin neprojde", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    assertLocalE2e();
    const stamp = Date.now();
    const email = `e2e-zakaznik+${stamp}@example.com`;
    const password = `${randomBytes(9).toString("base64url")}-zakaznik`;
    const newPassword = `${randomBytes(9).toString("base64url")}-nove`;

    // registrace
    await page.goto("/ucet/registrace");
    await page.getByLabel(t.name).fill("E2E Zákazník");
    await page.getByLabel(t.email).fill(email);
    await expect(page.getByLabel(t.password)).toHaveCount(0); // heslo až po potvrzení e-mailu
    await page.locator("#r-terms").check();
    await page.getByRole("button", { name: t.register }).click();
    await expect(page.getByTestId("check-email")).toBeVisible();
    const registeredAt = Date.now();

    // potvrzení odkazem z e-mailu (mezikrok s tlačítkem)
    const confirm = await waitForOutboxMessageWhere(email, (m) => m.text.includes("type=signup"));
    await page.goto(extractCustomerLinkPath(confirm));
    await page.getByRole("button", { name: t.confirmButton }).click();
    await page.waitForURL(/\/ucet\/nove-heslo\?prvni=1$/);
    await expect(page.getByRole("heading", { level: 1, name: t.firstPasswordTitle })).toBeVisible();
    await page.locator("#n-password").fill(password);
    await page.locator("#n-password-confirm").fill(password);
    await page.getByRole("button", { name: t.savePassword }).click();
    await page.waitForURL(/\/ucet\?heslo=ulozeno$/);
    await expect(page.getByTestId("customer-email")).toHaveText(email);

    // zákazník do administrace nepatří
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);

    // odhlášení
    await page.goto("/ucet");
    await page.getByRole("button", { name: t.signOut }).click();
    await page.waitForURL((url) => url.pathname === "/");

    // obnova hesla (throttle 1 e-mail / 60 s na adresu)
    await page.waitForTimeout(Math.max(0, registeredAt + 61_000 - Date.now()));
    await page.goto("/ucet/zapomenute-heslo");
    await page.getByLabel(t.email).fill(email);
    await page.getByRole("button", { name: t.sendLink }).click();
    await expect(page.getByTestId("check-email")).toBeVisible();
    const recovery = await waitForOutboxMessageWhere(email, (m) => m.text.includes("type=recovery"));
    await page.goto(extractCustomerLinkPath(recovery));
    await page.getByRole("button", { name: t.confirmButton }).click();
    await page.waitForURL(/\/ucet\/nove-heslo$/);
    await page.locator("#n-password").fill(newPassword);
    await page.locator("#n-password-confirm").fill(newPassword);
    await page.getByRole("button", { name: t.savePassword }).click();
    await page.waitForURL(/\/ucet\?heslo=ulozeno$/);
    await page.getByRole("button", { name: t.signOut }).click();
    await page.waitForURL((url) => url.pathname === "/");

    // přihlášení novým heslem (staré neplatí)
    await page.goto("/ucet/prihlaseni");
    await page.getByLabel(t.email).fill(email);
    await page.getByLabel(t.password).fill(password);
    await page.getByRole("button", { name: t.signIn }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(t.errors.invalidCredentials);
    await page.getByLabel(t.password).fill(newPassword);
    await page.getByRole("button", { name: t.signIn }).click();
    await page.waitForURL(/\/ucet$/);
    await expect(page.getByTestId("customer-email")).toHaveText(email);
  });
});
