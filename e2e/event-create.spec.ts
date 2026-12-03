import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { cs } from "../lib/i18n/cs";
import { markOrgReadyForPublishing } from "./helpers/db";
import { adminCredentials, assertLocalE2e, e2eBaseUrl } from "./helpers/env";
import { extractInvitePath, waitForOutboxMessage } from "./helpers/outbox";

test.skip(process.env.E2E !== "1", "E2E=1 zapíná e2e testy");

// Platný 1×1 PNG (kontrola je podle magic bytes, ne podle přípony).
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const t = cs.eventUi;
const a = cs.eventAdmin;

/** `<details>` podle textu `<summary>`; otevře ho, pokud je zavřený. */
async function openDisclosure(page: Page, summary: string): Promise<Locator> {
  const details = page
    .locator("details")
    .filter({ has: page.locator("summary").getByText(summary, { exact: true }) })
    .first();
  const open = await details.evaluate((el) => (el as HTMLDetailsElement).open);
  if (!open) await details.locator("summary").first().click();
  return details;
}

/** Platform admin založí organizaci a pozve ownera, owner přijme pozvánku (jako invite-flow). */
async function createOrgWithOwner(page: Page, browser: Browser, slug: string) {
  const stamp = Date.now();
  const ownerEmail = `e2e-ev+${stamp}@example.com`;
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
  await page.locator("#org-name").fill(`E2E akce ${stamp}`);
  await page.getByRole("button", { name: cs.platform.create }).click();
  await page.waitForURL(/\/admin\/platform\/organizations\/[0-9a-f-]{36}$/);

  await page.locator("#invite-email").fill(ownerEmail);
  await page.locator("#invite-role").selectOption("owner");
  await page.getByRole("button", { name: cs.platform.invite, exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: cs.invitations.inviteSent })).toBeVisible();

  const invitePath = extractInvitePath(await waitForOutboxMessage(ownerEmail));
  const context = await browser.newContext({ baseURL: e2eBaseUrl() });
  const owner = await context.newPage();
  await owner.goto(invitePath);
  await owner.locator("#invite-password").fill(ownerPassword);
  await owner.getByRole("button", { name: cs.invitations.createAndAccept }).click();
  await owner.waitForURL(`**/admin/${slug}`);
  return { context, owner };
}

test("owner vytvoří akci s kategorií, dvěma vlnami a promo kódem, přijme smlouvy a zveřejní ji", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  assertLocalE2e();
  const stamp = Date.now();
  const slug = `e2e-ev-${stamp}`;
  const eventName = `E2E koncert ${stamp}`;
  const { context, owner } = await createOrgWithOwner(page, browser, slug);

  try {
    // 1) nová akce (koncept)
    await owner.goto(`/admin/${slug}/events`);
    await owner.getByRole("link", { name: t.createEvent }).first().click();
    await owner.waitForURL(`**/admin/${slug}/events/new`);
    await owner.getByLabel(t.fields.name, { exact: true }).fill(eventName);
    await owner.getByLabel(t.fields.startsAt, { exact: true }).fill("2030-07-01T18:00");
    await owner.getByLabel(t.fields.endsAt, { exact: true }).fill("2030-07-01T23:00");
    await owner.getByLabel(t.fields.totalCapacity, { exact: true }).fill("100");
    await owner.getByRole("button", { name: t.create.submit }).click();
    await owner.waitForURL(/\/admin\/[^/]+\/events\/[0-9a-f-]{36}$/);
    const eventUrl = owner.url();
    await expect(owner.getByRole("heading", { level: 1, name: eventName })).toBeVisible();

    // 2) plakát (magic bytes PNG)
    await owner.getByLabel(t.cover.file).setInputFiles({ name: "plakat.png", mimeType: "image/png", buffer: PNG_1X1 });
    await owner.getByRole("button", { name: t.cover.submit }).click();
    await expect(owner.getByRole("status").filter({ hasText: a.coverSaved })).toBeVisible();

    // 3) kategorie
    await owner.goto(`${eventUrl}?tab=tickets`);
    const addType = await openDisclosure(owner, t.tickets.addType);
    await addType.getByLabel(t.tickets.typeName, { exact: true }).fill("Standard");
    await addType.getByLabel(t.tickets.typeCapacity, { exact: true }).fill("60");
    await addType.getByRole("button", { name: t.tickets.addType }).click();
    await expect(owner.getByRole("heading", { level: 3, name: "Standard" })).toBeVisible();

    // negativní případ: kategorie přes kapacitu akce (60 + 50 > 100) → odmítnuto větou, nic nevznikne
    const addAnother = await openDisclosure(owner, t.tickets.addType);
    await addAnother.getByLabel(t.tickets.typeName, { exact: true }).fill("Navíc");
    await addAnother.getByLabel(t.tickets.typeCapacity, { exact: true }).fill("50");
    await addAnother.getByRole("button", { name: t.tickets.addType }).click();
    await expect(owner.getByRole("alert").filter({ hasText: "překročil kapacitu akce" })).toBeVisible();
    await expect(owner.getByRole("heading", { level: 3, name: "Navíc" })).toHaveCount(0);

    // 4) dvě cenové vlny
    const waves = owner.getByRole("region", { name: t.tickets.wavesTitle }).locator("ul > li");
    const addWave1 = await openDisclosure(owner, t.tickets.addWave);
    await addWave1.getByLabel(t.tickets.wavePrice, { exact: true }).fill("500");
    await addWave1.getByLabel(t.tickets.waveStartsAt, { exact: true }).fill("2025-01-01T00:00");
    await addWave1.getByLabel(t.tickets.waveCapacity, { exact: true }).fill("20");
    await addWave1.getByRole("button", { name: t.tickets.addWave }).click();
    await expect(waves).toHaveCount(1);

    const addWave2 = await openDisclosure(owner, t.tickets.addWave);
    await addWave2.getByLabel(t.tickets.wavePrice, { exact: true }).fill("700");
    await addWave2.getByLabel(t.tickets.waveStartsAt, { exact: true }).fill("2025-01-01T00:00");
    await addWave2.getByRole("button", { name: t.tickets.addWave }).click();
    await expect(waves).toHaveCount(2);

    // negativní případ: cena pod minimem Stripe (15 Kč) se nepřijme
    const addWave3 = await openDisclosure(owner, t.tickets.addWave);
    await addWave3.getByLabel(t.tickets.wavePrice, { exact: true }).fill("10");
    await addWave3.getByLabel(t.tickets.waveStartsAt, { exact: true }).fill("2025-01-01T00:00");
    await addWave3.getByRole("button", { name: t.tickets.addWave }).click();
    await expect(addWave3.getByRole("alert").first()).toBeVisible();
    await expect(waves).toHaveCount(2);

    // 5) promo kód a duplicita (jiná velikost písmen)
    const addPromo = await openDisclosure(owner, t.tickets.addPromo);
    await addPromo.getByLabel(t.tickets.promoCode, { exact: true }).fill("e2e10");
    await addPromo.getByLabel(t.tickets.promoValue, { exact: true }).fill("10");
    await addPromo.getByRole("button", { name: t.tickets.addPromo }).click();
    await expect(owner.getByText("E2E10", { exact: true })).toBeVisible();

    const addPromoDup = await openDisclosure(owner, t.tickets.addPromo);
    await addPromoDup.getByLabel(t.tickets.promoCode, { exact: true }).fill("E2E10");
    await addPromoDup.getByLabel(t.tickets.promoValue, { exact: true }).fill("20");
    await addPromoDup.getByRole("button", { name: t.tickets.addPromo }).click();
    await expect(owner.getByRole("alert").filter({ hasText: "už v této akci existuje" })).toBeVisible();

    // 6) kontrola: chybí Stripe, smlouvy a fakturační údaje, Zveřejnit je zakázané
    await owner.goto(`${eventUrl}?tab=review`);
    for (const key of ["stripe", "contracts", "billing"] as const) {
      await expect(owner.getByText(a.checklist[key], { exact: true })).toBeVisible();
    }
    await expect(owner.getByRole("button", { name: a.publish.submit, exact: true })).toBeDisabled();

    // 7) smlouvy (owner)
    await owner.goto(`/admin/${slug}/settings/contracts`);
    await owner.getByRole("checkbox", { name: cs.contracts.checkbox }).check();
    await owner.getByRole("button", { name: cs.contracts.submit }).click();
    await expect(owner.getByRole("status").filter({ hasText: cs.contracts.accepted })).toBeVisible();

    // 8) fixtura: Stripe účet aktivní + fakturační údaje (Stripe se v e2e nevolá)
    await markOrgReadyForPublishing(slug, `E${String(stamp).slice(-8)}`);

    // 9) kontrola je čistá, zveřejnění vyžaduje obě potvrzení
    await owner.goto(`${eventUrl}?tab=review`);
    await expect(owner.getByText(t.review.allDone)).toBeVisible();
    await owner.getByRole("button", { name: a.publish.submit, exact: true }).click();
    await expect(owner.getByRole("alert").filter({ hasText: a.errors.publishConfirm })).toBeVisible();
    await owner.getByRole("checkbox", { name: a.publish.confirmVat }).check();
    await owner.getByRole("checkbox", { name: a.publish.confirmBilling }).check();
    await owner.getByRole("button", { name: a.publish.submit, exact: true }).click();
    await expect(owner.getByRole("status").filter({ hasText: a.published })).toBeVisible();

    // 10) po obnovení je akce zveřejněná, veřejná stránka přijde až ve F2
    await owner.reload();
    await expect(owner.getByRole("heading", { name: t.review.publishedTitle })).toBeVisible();
    await expect(owner.getByText(`/${slug}/`)).toBeVisible();
    await expect(owner.getByText(t.review.publicSoon)).toBeVisible();

    // 11) zpět do konceptu (bez prodeje jde)
    await owner.getByRole("button", { name: a.publish.unpublish }).click();
    await owner.getByRole("button", { name: t.confirm.yes }).click();
    await expect(owner.getByRole("heading", { name: t.review.publishTitle })).toBeVisible();

    // 12) cizí organizace: stránka akce cizí organizace neexistuje (404, ne 403)
    const foreign = await owner.goto("/admin/3lwave/events/00000000-0000-4000-8000-000000000000");
    expect(foreign?.status()).toBe(404);
  } finally {
    await context.close();
  }
});
