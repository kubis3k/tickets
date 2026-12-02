import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
const service = {
  register: vi.fn(async () => {}),
  login: vi.fn(async () => ({ ok: false })),
  forgot: vi.fn(async () => {}),
  setNewPassword: vi.fn(async () => true),
  deleteAccount: vi.fn(async (): Promise<{ ok: true } | { ok: false; reason: string }> => ({
    ok: true,
  })),
};
vi.mock("@/lib/customers/service", () => ({
  getCustomerAuthService: () => service,
  requestIp: async () => "1.2.3.4",
}));
const requireCustomer = vi.fn();
vi.mock("@/lib/auth/guards", () => ({ requireCustomer: () => requireCustomer() }));
const signOut = vi.fn();
vi.mock("@/lib/auth/supabase-server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signOut } }),
}));

import { cs } from "@/lib/i18n/cs";
import {
  deleteCustomerAccountAction,
  forgotPasswordAction,
  loginCustomerAction,
  registerCustomerAction,
  setNewPasswordAction,
  signOutCustomerAction,
} from "./actions";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const CUSTOMER = { id: "u1", email: "a@b.cz", customerId: "c1", name: "A" };

beforeEach(() => {
  for (const fn of Object.values(service)) fn.mockClear();
  service.login.mockResolvedValue({ ok: false });
  requireCustomer.mockReset().mockResolvedValue(CUSTOMER);
  signOut.mockReset();
});

describe("registerCustomerAction", () => {
  const valid = { email: "A@B.cz", password: "heslo-1234", name: "Jan", terms: "on" };

  it("platná data → služba s normalizovaným e-mailem a IP, vždy done", async () => {
    expect(await registerCustomerAction({}, form(valid))).toEqual({ done: true });
    expect(service.register).toHaveBeenCalledWith(
      { email: "a@b.cz", password: "heslo-1234", name: "Jan", terms: true },
      "1.2.3.4",
    );
  });

  it("bez souhlasu nebo s krátkým heslem → chyba, služba se nevolá", async () => {
    const noTerms: Record<string, string> = { ...valid };
    delete noTerms.terms;
    expect(await registerCustomerAction({}, form(noTerms))).toEqual({
      error: cs.customer.errors.invalidRegister,
    });
    expect(await registerCustomerAction({}, form({ ...valid, password: "kratke" }))).toEqual({
      error: cs.customer.errors.invalidRegister,
    });
    expect(service.register).not.toHaveBeenCalled();
  });
});

describe("loginCustomerAction", () => {
  const valid = { email: "a@b.cz", password: "x" };

  it("chyba je vždy obecná věta z cs.ts", async () => {
    expect(await loginCustomerAction({}, form(valid))).toEqual({
      error: "Nesprávný e-mail nebo heslo. Pokud ses právě registroval/a, potvrď e-mail.",
    });
    expect(await loginCustomerAction({}, form({ email: "x", password: "" }))).toEqual({
      error: cs.customer.errors.invalidCredentials,
    });
  });

  it("úspěch → redirect na /ucet nebo povolený next", async () => {
    service.login.mockResolvedValue({ ok: true });
    await expect(loginCustomerAction({}, form(valid))).rejects.toThrow("REDIRECT:/ucet");
    await expect(
      loginCustomerAction({}, form({ ...valid, next: "/ucet/nove-heslo" })),
    ).rejects.toThrow("REDIRECT:/ucet/nove-heslo");
  });

  it("podvržené next (/admin, //evil) → zamítnuto validací, žádný redirect mimo /ucet", async () => {
    service.login.mockResolvedValue({ ok: true });
    expect(await loginCustomerAction({}, form({ ...valid, next: "/admin" }))).toEqual({
      error: cs.customer.errors.invalidCredentials,
    });
    expect(await loginCustomerAction({}, form({ ...valid, next: "//evil" }))).toEqual({
      error: cs.customer.errors.invalidCredentials,
    });
    expect(service.login).not.toHaveBeenCalled();
  });
});

describe("forgotPasswordAction", () => {
  it("vždy done pro platný e-mail", async () => {
    expect(await forgotPasswordAction({}, form({ email: " X@y.cz" }))).toEqual({ done: true });
    expect(service.forgot).toHaveBeenCalledWith("x@y.cz", "1.2.3.4");
  });
  it("neplatný e-mail → chyba", async () => {
    expect(await forgotPasswordAction({}, form({ email: "x" }))).toEqual({
      error: cs.customer.errors.invalidEmail,
    });
  });
});

describe("akce přihlášeného zákazníka začínají requireCustomer", () => {
  it("bez zákaznické session (guard přesměruje) se nic neprovede", async () => {
    requireCustomer.mockRejectedValue(new Error("REDIRECT:/ucet/prihlaseni"));
    const pw = { password: "heslo-1234", passwordConfirm: "heslo-1234" };
    await expect(setNewPasswordAction({}, form(pw))).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
    await expect(signOutCustomerAction()).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
    await expect(
      deleteCustomerAccountAction({}, form({ confirmEmail: "a@b.cz" })),
    ).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
    expect(service.setNewPassword).not.toHaveBeenCalled();
    expect(service.deleteAccount).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("nové heslo: neshoda → chyba; úspěch → /ucet", async () => {
    expect(
      await setNewPasswordAction({}, form({ password: "heslo-1234", passwordConfirm: "jine-12345" })),
    ).toEqual({ error: cs.customer.errors.invalidPassword });
    await expect(
      setNewPasswordAction({}, form({ password: "heslo-1234", passwordConfirm: "heslo-1234" })),
    ).rejects.toThrow("REDIRECT:/ucet?heslo=ulozeno");
  });

  it("odhlášení → signOut a /", async () => {
    await expect(signOutCustomerAction()).rejects.toThrow("REDIRECT:/");
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("smazání: předá přihlášeného zákazníka, nesoulad → chyba", async () => {
    service.deleteAccount.mockResolvedValueOnce({ ok: false, reason: "mismatch" });
    expect(await deleteCustomerAccountAction({}, form({ confirmEmail: "x@y.cz" }))).toEqual({
      error: cs.customer.errors.deleteMismatch,
    });
    expect(service.deleteAccount).toHaveBeenCalledWith(CUSTOMER, "x@y.cz");
    await expect(
      deleteCustomerAccountAction({}, form({ confirmEmail: "a@b.cz" })),
    ).rejects.toThrow("REDIRECT:/");
  });
});
