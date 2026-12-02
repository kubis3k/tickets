import { describe, expect, it } from "vitest";
import { isDevToolsEnabled } from "./dev-tools";

describe("isDevToolsEnabled", () => {
  it("vývoj (NODE_ENV=development) → ano", () => {
    expect(isDevToolsEnabled({ NODE_ENV: "development" })).toBe(true);
  });

  it("Vercel preview (production build + VERCEL_ENV=preview) → ano", () => {
    expect(isDevToolsEnabled({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toBe(true);
  });

  it("produkce na Vercelu → ne", () => {
    expect(isDevToolsEnabled({ NODE_ENV: "production", VERCEL_ENV: "production" })).toBe(false);
  });

  it("produkční build mimo Vercel (bez VERCEL_ENV) → ne", () => {
    expect(isDevToolsEnabled({ NODE_ENV: "production" })).toBe(false);
  });
});
