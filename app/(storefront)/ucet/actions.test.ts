import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
/** after() z next/server: callback se jen zachytí, test ho spouští ručně. */
const scheduled: (() => unknown)[] = [];
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void scheduled.push(fn) }));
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
const requireCustomerSession = vi.fn();
vi.mock("@/lib/auth/guards", () => ({
  requireCustomer: () => requireCustomer(),
  requireCustomerSession: () => requireCustomerSession(),
}));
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
  scheduled.length = 0;
  for (const fn of Object.values(service)) fn.mockClear();
  service.login.mockResolvedValue({ ok: false });
  requireCustomer.mockReset().mockResolvedValue(CUSTOMER);
  requireCustomerSession.mockReset().mockResolvedValue({ id: "u1", email: "a@b.cz" });
  signOut.mockReset();
});

describe("registerCustomerAction", () => {
  const valid = { email: "A@B.cz", name: "Jan", terms: "on" };

  it("odpoví done hned, práce běží až v after() (nečeká na službu)", async () => {
    let release: () => void = () => {};
    service.register.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    expect(await registerCustomerAction({}, form(valid))).toEqual({ done: true });
    expect(service.register).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    const pending = scheduled[0]!();
    expect(service.register).toHaveBeenCalledWith({ email: "a@b.cz", name: "Jan" }, "1.2.3.4");
    release();
    await pending;
  });

  it("heslo z formuláře se ignoruje (registrace heslo nesbírá)", async () => {
    await registerCustomerAction({}, form({ ...valid, password: "utocnikovo-heslo" }));
    await scheduled[0]!();
    expect(service.register).toHaveBeenCalledWith({ email: "a@b.cz", name: "Jan" }, "1.2.3.4");
  });

  it("chyba → zachová e-mail, jméno a souhlas, označí pole, služba se nevolá", async () => {
    expect(
      await registerCustomerAction({}, form({ email: "spatny", name: "Jan", terms: "on" })),
    ).toEqual({
      error: cs.customer.errors.invalidRegister,
      fields: ["email"],
      values: { email: "spatny", name: "Jan", terms: true },
    });
    const noTerms = await registerCustomerAction({}, form({ email: "a@b.cz", name: "Jan" }));
    expect(noTerms.fields).toEqual(["terms"]);
    expect(noTerms.values).toEqual({ email: "a@b.cz", name: "Jan", terms: false });
    expect(scheduled).toHaveLength(0);
  });
});

describe("loginCustomerAction", () => {
  const valid = { email: "a@b.cz", password: "x" };

  it("chyba je vždy obecná, vrací e-mail (nikdy heslo)", async () => {
    const res = await loginCustomerAction({}, form(valid));
    expect(res).toEqual({
      error: "Nesprávný e-mail nebo heslo. Pokud ses právě registroval/a, potvrď e-mail.",
      fields: ["email", "password"],
      values: { email: "a@b.cz" },
    });
    expect(JSON.stringify(res)).not.toContain('"x"');
    expect((await loginCustomerAction({}, form({ email: "x", password: "" }))).error).toBe(
      cs.customer.errors.invalidCredentials,
    );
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
    for (const next of ["/admin", "//evil"]) {
      expect((await loginCustomerAction({}, form({ ...valid, next }))).error).toBe(
        cs.customer.errors.invalidCredentials,
      );
    }
    expect(service.login).not.toHaveBeenCalled();
  });
});

describe("forgotPasswordAction", () => {
  it("vždy done hned, práce v after()", async () => {
    expect(await forgotPasswordAction({}, form({ email: " X@y.cz" }))).toEqual({ done: true });
    expect(service.forgot).not.toHaveBeenCalled();
    await scheduled[0]!();
    expect(service.forgot).toHaveBeenCalledWith("x@y.cz", "1.2.3.4");
  });
  it("neplatný e-mail → chyba se zachovaným polem", async () => {
    expect(await forgotPasswordAction({}, form({ email: "x" }))).toEqual({
      error: cs.customer.errors.invalidEmail,
      fields: ["email"],
      values: { email: "x" },
    });
  });
});

describe("akce přihlášeného", () => {
  it("bez zákaznické session (guard přesměruje) se nic neprovede", async () => {
    requireCustomer.mockRejectedValue(new Error("REDIRECT:/ucet/prihlaseni"));
    requireCustomerSession.mockRejectedValue(new Error("REDIRECT:/ucet/prihlaseni"));
    const pw = { password: "heslo-1234", passwordConfirm: "heslo-1234" };
    await expect(setNewPasswordAction({}, form(pw))).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
    await expect(signOutCustomerAction()).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
    await expect(deleteCustomerAccountAction({}, form({ confirmEmail: "a@b.cz" }))).rejects.toThrow(
      "REDIRECT:/ucet/prihlaseni",
    );
    expect(service.setNewPassword).not.toHaveBeenCalled();
    expect(service.deleteAccount).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("nové heslo: krátké a neshoda mají zvlášť chyby; úspěch → /ucet", async () => {
    expect(
      await setNewPasswordAction({}, form({ password: "kratke", passwordConfirm: "kratke" })),
    ).toEqual({
      error: cs.customer.errors.passwordLength,
      fields: ["password"],
    });
    expect(
      await setNewPasswordAction(
        {},
        form({ password: "heslo-1234", passwordConfirm: "jine-12345" }),
      ),
    ).toEqual({ error: cs.customer.errors.passwordMismatch, fields: ["passwordConfirm"] });
    await expect(
      setNewPasswordAction({}, form({ password: "heslo-1234", passwordConfirm: "heslo-1234" })),
    ).rejects.toThrow("REDIRECT:/ucet?heslo=ulozeno");
  });

  it("odhlášení stačí jakákoli session (člen týmu bez customers) → signOut a /", async () => {
    requireCustomer.mockRejectedValue(new Error("REDIRECT:/ucet/prihlaseni"));
    await expect(signOutCustomerAction()).rejects.toThrow("REDIRECT:/");
    expect(requireCustomerSession).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("smazání: předá přihlášeného zákazníka, nesoulad → chyba", async () => {
    service.deleteAccount.mockResolvedValueOnce({ ok: false, reason: "mismatch" });
    expect(await deleteCustomerAccountAction({}, form({ confirmEmail: "x@y.cz" }))).toEqual({
      error: cs.customer.errors.deleteMismatch,
      fields: ["confirmEmail"],
    });
    expect(service.deleteAccount).toHaveBeenCalledWith(CUSTOMER, "x@y.cz");
    await expect(deleteCustomerAccountAction({}, form({ confirmEmail: "a@b.cz" }))).rejects.toThrow(
      "REDIRECT:/",
    );
  });
});
