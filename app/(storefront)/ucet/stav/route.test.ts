import { beforeEach, describe, expect, it, vi } from "vitest";

const guard = vi.fn();
vi.mock("@/lib/auth/guards", () => ({ requireCustomerOrNull: () => guard() }));

import { GET } from "./route";

beforeEach(() => guard.mockReset());

describe("GET /ucet/stav", () => {
  it("bez session / člen týmu bez customers / nepotvrzený (guard vrací null) → { account: null }", async () => {
    guard.mockResolvedValue(null);
    const res = await GET();
    expect(await res.json()).toEqual({ account: null });
  });

  it("zákazník → jen name a email (žádné id ani role)", async () => {
    guard.mockResolvedValue({ id: "auth-1", customerId: "c-1", email: "j@x.cz", name: "Jana" });
    const res = await GET();
    expect(await res.json()).toEqual({ account: { name: "Jana", email: "j@x.cz" } });
  });

  it("Cache-Control: no-store, private", async () => {
    guard.mockResolvedValue(null);
    const res = await GET();
    expect(res.headers.get("Cache-Control")).toBe("no-store, private");
  });
});
