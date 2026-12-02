import { describe, expect, it } from "vitest";
import { avatarInitial, displayNameFromEmail } from "./user-display";

describe("displayNameFromEmail", () => {
  it("rozdělí lokální část na slova s velkým písmenem", () => {
    expect(displayNameFromEmail("jana.novak@example.com")).toBe("Jana Novak");
    expect(displayNameFromEmail("pepa_z-brna@example.com")).toBe("Pepa Z Brna");
  });
  it("jednoslovná lokální část", () => {
    expect(displayNameFromEmail("jana@example.com")).toBe("Jana");
  });
  it("bez použitelné lokální části vrátí celý e-mail", () => {
    expect(displayNameFromEmail("...@example.com")).toBe("...@example.com");
  });
});

describe("avatarInitial", () => {
  it("velké písmeno včetně diakritiky", () => {
    expect(avatarInitial("štěpán")).toBe("Š");
  });
  it("prázdný vstup", () => {
    expect(avatarInitial("  ")).toBe("?");
  });
});
