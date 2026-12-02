import { render } from "@react-email/components";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { brand } from "@/lib/config/brand";
import type { SendEmailInput } from "@/lib/email/send";
import { CustomerConfirm } from "@/lib/email/templates/customer-confirm";
import { CustomerExists } from "@/lib/email/templates/customer-exists";
import { CustomerRecovery } from "@/lib/email/templates/customer-recovery";
import { createCustomerMailer } from "./mailer";

const url = "https://app.example.test/ucet/potvrzeni?token_hash=abc&type=signup";

describe("šablony e-mailů zákaznického účtu", () => {
  it("potvrzení: odkaz, brand, upozornění nežádal/a, bez obrázků", async () => {
    const html = await render(createElement(CustomerConfirm, { url }));
    const text = await render(createElement(CustomerConfirm, { url }), { plainText: true });
    expect(html).toContain(`href="${url.replace("&", "&amp;")}"`);
    expect(html).toContain(brand.name);
    expect(text).toContain("Pokud jsi o registraci nežádal/a, e-mail ignoruj");
    expect(text).toContain(url);
    expect(html).not.toMatch(/<img/i);
  });

  it("obnova hesla: odkaz a upozornění", async () => {
    const recovery = url.replace("signup", "recovery");
    const text = await render(createElement(CustomerRecovery, { url: recovery }), {
      plainText: true,
    });
    expect(text).toContain(recovery);
    expect(text).toContain("Nastavit nové heslo");
    expect(text).toContain("Pokud jsi o obnovu hesla nežádal/a");
    expect(text).toContain("odhlásíme na ostatních zařízeních");
    expect(text).not.toContain("administrace");
  });

  it("obnova hesla člena týmu: upozornění na společné heslo s administrací", async () => {
    const text = await render(createElement(CustomerRecovery, { url, teamMember: true }), {
      plainText: true,
    });
    expect(text).toContain("heslo je společné i pro přihlášení do administrace");
  });

  it("potvrzení registrace vede k vytvoření hesla", async () => {
    const text = await render(createElement(CustomerConfirm, { url }), { plainText: true });
    expect(text).toContain("vytvoříš heslo");
  });

  it("účet existuje: jen odkazy na přihlášení a obnovu, žádný token", async () => {
    const html = await render(
      createElement(CustomerExists, {
        loginUrl: "https://app.example.test/ucet/prihlaseni",
        forgotUrl: "https://app.example.test/ucet/zapomenute-heslo",
      }),
    );
    expect(html).toContain('href="https://app.example.test/ucet/prihlaseni"');
    expect(html).toContain('href="https://app.example.test/ucet/zapomenute-heslo"');
    expect(html).not.toContain("token_hash");
    expect(html).not.toMatch(/<img/i);
  });
});

describe("createCustomerMailer", () => {
  it("posílá správné šablony a předměty", async () => {
    const send = vi.fn<(input: SendEmailInput) => Promise<{ id: string }>>(async () => ({ id: "1" }));
    const mailer = createCustomerMailer(send);
    await mailer.confirm("a@b.cz", url);
    await mailer.exists("a@b.cz", "l", "f");
    await mailer.recovery("a@b.cz", url, { teamMember: false });
    expect(send.mock.calls.map(([i]) => [i.to, i.subject])).toEqual([
      ["a@b.cz", `Potvrď registraci (${brand.name})`],
      ["a@b.cz", `Účet už existuje (${brand.name})`],
      ["a@b.cz", `Obnova hesla (${brand.name})`],
    ]);
  });
});
