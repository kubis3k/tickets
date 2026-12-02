import { describe, expect, it } from "vitest";
import { headerAccount } from "./header";

describe("headerAccount", () => {
  it("bez session nebo s nepotvrzeným e-mailem → null", () => {
    expect(headerAccount(null)).toBeNull();
    expect(headerAccount({ email: "a@b.cz", email_confirmed_at: null })).toBeNull();
    expect(headerAccount({ email: "", email_confirmed_at: "x" })).toBeNull();
  });

  it("iniciála z jména, jinak z e-mailu, velkým písmenem", () => {
    expect(
      headerAccount({ email: "a@b.cz", email_confirmed_at: "x", user_metadata: { name: " čeněk " } }),
    ).toEqual({ name: "čeněk", email: "a@b.cz", initial: "Č" });
    expect(headerAccount({ email: "zuzka@b.cz", email_confirmed_at: "x", user_metadata: {} })).toEqual({
      name: null,
      email: "zuzka@b.cz",
      initial: "Z",
    });
    expect(
      headerAccount({ email: "a@b.cz", email_confirmed_at: "x", user_metadata: { name: 42 } })?.name,
    ).toBeNull();
  });
});
