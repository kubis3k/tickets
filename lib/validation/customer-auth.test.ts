import { describe, expect, it } from "vitest";
import {
  CUSTOMER_HOME,
  PASSWORD_MAX,
  PASSWORD_MIN,
  customerNext,
  customerVerifySchema,
  deleteAccountSchema,
  forgotSchema,
  loginSchema,
  newPasswordSchema,
  registerSchema,
} from "./customer-auth";

const valid = { email: "Jan@Example.CZ ", password: "a".repeat(10), name: "Jan", terms: true };

describe("registerSchema", () => {
  it("normalizuje e-mail (trim, lower-case)", () => {
    const r = registerSchema.parse(valid);
    expect(r.email).toBe("jan@example.cz");
    expect(r.name).toBe("Jan");
  });

  it("heslo 10–72 znaků, bez pravidel skladby", () => {
    expect(PASSWORD_MIN).toBe(10);
    expect(PASSWORD_MAX).toBe(72);
    expect(registerSchema.safeParse({ ...valid, password: "a".repeat(9) }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: "a".repeat(10) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: "a".repeat(72) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: "a".repeat(73) }).success).toBe(false);
  });

  it("e-mail max 254 znaků", () => {
    // 64 + 1 + 3 × 61 + k + 3 = 251 + k
    const mk = (k: number) =>
      `${"a".repeat(64)}@${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.${"e".repeat(k)}.cz`;
    expect(mk(3)).toHaveLength(254);
    expect(registerSchema.safeParse({ ...valid, email: mk(3) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, email: mk(4) }).success).toBe(false);
  });

  it("jméno 1–100 znaků (po trim)", () => {
    expect(registerSchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, name: "x".repeat(100) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, name: "x".repeat(101) }).success).toBe(false);
  });

  it("souhlas musí být true", () => {
    expect(registerSchema.safeParse({ ...valid, terms: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, terms: "on" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, terms: undefined }).success).toBe(false);
  });

  it("neplatný e-mail neprojde", () => {
    expect(registerSchema.safeParse({ ...valid, email: "jan" }).success).toBe(false);
  });
});

describe("loginSchema / forgotSchema / newPasswordSchema", () => {
  it("login vyžaduje e-mail a neprázdné heslo", () => {
    expect(loginSchema.safeParse({ email: "a@b.cz", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.cz", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.cz", password: "x".repeat(73) }).success).toBe(false);
  });

  it("forgot jen e-mail", () => {
    expect(forgotSchema.parse({ email: " A@B.cz" }).email).toBe("a@b.cz");
    expect(forgotSchema.safeParse({ email: "" }).success).toBe(false);
  });

  it("nové heslo 10–72 a shoda s potvrzením", () => {
    const pw = "b".repeat(10);
    expect(newPasswordSchema.safeParse({ password: pw, passwordConfirm: pw }).success).toBe(true);
    expect(newPasswordSchema.safeParse({ password: pw, passwordConfirm: `${pw}x` }).success).toBe(false);
    expect(
      newPasswordSchema.safeParse({ password: "b".repeat(9), passwordConfirm: "b".repeat(9) }).success,
    ).toBe(false);
  });

  it("smazání účtu: potvrzovací e-mail normalizovaný", () => {
    expect(deleteAccountSchema.parse({ confirmEmail: " A@B.cz " }).confirmEmail).toBe("a@b.cz");
  });
});

describe("customerVerifySchema", () => {
  const base = { token_hash: "abc", type: "signup" };

  it("type jen signup | recovery", () => {
    expect(customerVerifySchema.safeParse(base).success).toBe(true);
    expect(customerVerifySchema.safeParse({ ...base, type: "recovery" }).success).toBe(true);
    for (const type of ["email", "magiclink", "invite", "email_change", ""]) {
      expect(customerVerifySchema.safeParse({ ...base, type }).success, type).toBe(false);
    }
  });

  it("next jen /ucet*", () => {
    for (const next of ["/ucet", "/ucet/", "/ucet/nove-heslo", "/ucet?x=1"]) {
      expect(customerVerifySchema.safeParse({ ...base, next }).success, next).toBe(true);
    }
    for (const next of [
      "//evil",
      "//evil.com/ucet",
      "/admin",
      "/ucetx",
      "/ucet/../admin",
      "/ucet/%2e%2e/admin",
      "/ucet\\evil",
      "https://evil/ucet",
      "/ucet/\nx",
    ]) {
      expect(customerVerifySchema.safeParse({ ...base, next }).success, next).toBe(false);
    }
  });

  it("token_hash povinný, max 2048", () => {
    expect(customerVerifySchema.safeParse({ ...base, token_hash: "" }).success).toBe(false);
    expect(customerVerifySchema.safeParse({ ...base, token_hash: "x".repeat(2049) }).success).toBe(
      false,
    );
  });
});

describe("customerNext", () => {
  it("propustí jen /ucet*, jinak /ucet", () => {
    expect(CUSTOMER_HOME).toBe("/ucet");
    expect(customerNext("/ucet/nove-heslo")).toBe("/ucet/nove-heslo");
    expect(customerNext("/admin")).toBe("/ucet");
    expect(customerNext("//evil")).toBe("/ucet");
    expect(customerNext("/ucetx")).toBe("/ucet");
    expect(customerNext(undefined)).toBe("/ucet");
    expect(customerNext(null)).toBe("/ucet");
  });
});
