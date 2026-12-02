import { describe, expect, it } from "vitest";
import { unauthenticatedRedirect } from "./proxy-rules";

describe("unauthenticatedRedirect (proxy)", () => {
  it("/ucet a /ucet/nove-heslo bez session → /ucet/prihlaseni", () => {
    expect(unauthenticatedRedirect("/ucet", "")).toBe("/ucet/prihlaseni");
    expect(unauthenticatedRedirect("/ucet/nove-heslo", "")).toBe(
      "/ucet/prihlaseni?next=%2Fucet%2Fnove-heslo",
    );
    expect(unauthenticatedRedirect("/ucet/neznama", "")).toBe(
      "/ucet/prihlaseni?next=%2Fucet%2Fneznama",
    );
  });

  it("veřejné podcesty účtu projdou", () => {
    for (const p of [
      "/ucet/prihlaseni",
      "/ucet/registrace",
      "/ucet/zapomenute-heslo",
      "/ucet/potvrzeni",
      "/ucet/potvrzeni/verify",
    ]) {
      expect(unauthenticatedRedirect(p, ""), p).toBeNull();
    }
  });

  it("týmové cesty dál na /login, ostatní storefront projde", () => {
    expect(unauthenticatedRedirect("/admin/x", "?a=1")).toBe("/login?next=%2Fadmin%2Fx%3Fa%3D1");
    expect(unauthenticatedRedirect("/scan", "")).toBe("/login?next=%2Fscan");
    expect(unauthenticatedRedirect("/", "")).toBeNull();
    expect(unauthenticatedRedirect("/ucetni", "")).toBeNull();
    expect(unauthenticatedRedirect("/moje-vstupenky", "")).toBeNull();
  });
});
