import { describe, expect, it } from "vitest";
import { isExpiredAuthCode, loginErrorUrl, parseLoginError } from "./login-error";

describe("parseLoginError", () => {
  it("chybějící param → null", () => {
    expect(parseLoginError(undefined)).toBeNull();
    expect(parseLoginError(null)).toBeNull();
  });

  it.each(["expired", "callback", "no_account"])("známý kód %s projde", (code) => {
    expect(parseLoginError(code)).toBe(code);
  });

  it("neznámá hodnota → callback", () => {
    expect(parseLoginError("<script>")).toBe("callback");
    expect(parseLoginError("")).toBe("callback");
    expect(parseLoginError(42)).toBe("callback");
  });

  it("pole → první hodnota", () => {
    expect(parseLoginError(["expired", "x"])).toBe("expired");
  });
});

describe("loginErrorUrl", () => {
  it("bez next", () => {
    expect(loginErrorUrl("expired")).toBe("/login?error=expired");
  });

  it("bezpečné next se přidá", () => {
    expect(loginErrorUrl("callback", "/admin/acme")).toBe(
      "/login?error=callback&next=%2Fadmin%2Facme",
    );
  });

  it("nebezpečné next se zahodí", () => {
    expect(loginErrorUrl("callback", "//evil.com")).toBe("/login?error=callback");
    expect(loginErrorUrl("callback", "https://evil.com")).toBe("/login?error=callback");
  });
});

describe("isExpiredAuthCode", () => {
  it("rozpozná kódy vypršení", () => {
    expect(isExpiredAuthCode("otp_expired")).toBe(true);
    expect(isExpiredAuthCode("flow_state_expired")).toBe(true);
    expect(isExpiredAuthCode("flow_state_not_found")).toBe(true);
  });

  it("ostatní ne", () => {
    expect(isExpiredAuthCode("access_denied")).toBe(false);
    expect(isExpiredAuthCode(undefined)).toBe(false);
  });
});
