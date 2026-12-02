import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const APP = "http://localhost:3000";
vi.mock("@/lib/config/env.client", () => ({
  getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: APP }),
}));
const completeVerify = vi.fn();
vi.mock("@/lib/customers/service", () => ({
  getCustomerAuthService: () => ({ completeVerify }),
}));

import { POST } from "./route";

function req(fields: Record<string, string>, headers: Record<string, string> = { origin: APP }) {
  const body = new URLSearchParams(fields);
  return new NextRequest(`${APP}/ucet/potvrzeni/verify`, {
    method: "POST",
    body,
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
  });
}

const location = (res: Response) => res.headers.get("location");
const ok = { token_hash: "th", type: "signup" };

beforeEach(() => {
  completeVerify.mockReset().mockResolvedValue({ ok: true, type: "signup" });
});

describe("POST /ucet/potvrzeni/verify", () => {
  it("chybí Origin → nikdy verifyOtp, 303 na přihlášení s expired", async () => {
    const res = await POST(req(ok, {}));
    expect(res.status).toBe(303);
    expect(location(res)).toBe(`${APP}/ucet/prihlaseni?error=expired`);
    expect(completeVerify).not.toHaveBeenCalled();
  });

  it("cizí Origin nebo cross-site Sec-Fetch-Site → nikdy verifyOtp", async () => {
    await POST(req(ok, { origin: "https://evil.example" }));
    await POST(req(ok, { origin: APP, "sec-fetch-site": "cross-site" }));
    expect(completeVerify).not.toHaveBeenCalled();
  });

  it("signup → vytvoření hesla /ucet/nove-heslo?prvni=1", async () => {
    const res = await POST(req(ok, { origin: APP, "sec-fetch-site": "same-origin" }));
    expect(completeVerify).toHaveBeenCalledWith("th", "signup");
    expect(location(res)).toBe(`${APP}/ucet/nove-heslo?prvni=1`);
  });

  it("next=/admin → validace selže, verifyOtp se nevolá, žádný redirect do adminu", async () => {
    const res = await POST(req({ ...ok, next: "/admin" }));
    expect(location(res)).toBe(`${APP}/ucet/prihlaseni?error=expired`);
    expect(completeVerify).not.toHaveBeenCalled();
  });

  it("povolený next uvnitř /ucet projde validací, signup přesto vede na vytvoření hesla", async () => {
    const res = await POST(req({ ...ok, next: "/ucet?x=1" }));
    expect(completeVerify).toHaveBeenCalled();
    expect(location(res)).toBe(`${APP}/ucet/nove-heslo?prvni=1`);
  });

  it("recovery → /ucet/nove-heslo", async () => {
    completeVerify.mockResolvedValue({ ok: true, type: "recovery" });
    const res = await POST(req({ ...ok, type: "recovery" }));
    expect(location(res)).toBe(`${APP}/ucet/nove-heslo`);
  });

  it("neplatný typ (magiclink, email) → expired bez verifyOtp", async () => {
    for (const type of ["magiclink", "email", "invite"]) {
      const res = await POST(req({ ...ok, type }));
      expect(location(res)).toBe(`${APP}/ucet/prihlaseni?error=expired`);
    }
    expect(completeVerify).not.toHaveBeenCalled();
  });

  it("neplatný / použitý token → expired", async () => {
    completeVerify.mockResolvedValue({ ok: false });
    const res = await POST(req(ok));
    expect(location(res)).toBe(`${APP}/ucet/prihlaseni?error=expired`);
  });
});
