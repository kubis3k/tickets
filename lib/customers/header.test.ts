import { describe, expect, it, vi } from "vitest";
import { customerStatePayload, fetchHeaderAccount, headerAccountFromState } from "./header";

describe("customerStatePayload", () => {
  it("bez zákazníka → account null", () => {
    expect(customerStatePayload(null)).toEqual({ account: null });
  });
  it("vrací jen name a email", () => {
    const input = { name: "Jana", email: "j@x.cz", id: "x", role: "owner" };
    expect(customerStatePayload(input)).toEqual({ account: { name: "Jana", email: "j@x.cz" } });
  });
});

describe("headerAccountFromState", () => {
  it("neplatný nebo prázdný payload → null", () => {
    expect(headerAccountFromState(null)).toBeNull();
    expect(headerAccountFromState("x")).toBeNull();
    expect(headerAccountFromState({})).toBeNull();
    expect(headerAccountFromState({ account: null })).toBeNull();
    expect(headerAccountFromState({ account: { name: "A", email: " " } })).toBeNull();
  });

  it("iniciála z jména, jinak z e-mailu, velkým písmenem", () => {
    expect(headerAccountFromState({ account: { name: " čeněk ", email: "a@b.cz" } })).toEqual({
      name: "čeněk",
      email: "a@b.cz",
      initial: "Č",
    });
    expect(headerAccountFromState({ account: { name: null, email: "zuzka@b.cz" } })).toEqual({
      name: null,
      email: "zuzka@b.cz",
      initial: "Z",
    });
    expect(headerAccountFromState({ account: { name: 42, email: "a@b.cz" } })?.name).toBeNull();
  });
});

describe("fetchHeaderAccount", () => {
  const json = (body: unknown, ok = true) =>
    vi.fn(async () => ({ ok, json: async () => body }) as Response);

  it("volá /ucet/stav bez cache a vrací účet", async () => {
    const f = json({ account: { name: "Jana", email: "j@x.cz" } });
    await expect(fetchHeaderAccount(f)).resolves.toMatchObject({ email: "j@x.cz", initial: "J" });
    expect(f).toHaveBeenCalledWith("/ucet/stav", { cache: "no-store", credentials: "same-origin" });
  });
  it("account null, HTTP chyba i výjimka → null", async () => {
    await expect(fetchHeaderAccount(json({ account: null }))).resolves.toBeNull();
    await expect(fetchHeaderAccount(json({}, false))).resolves.toBeNull();
    const boom = vi.fn(async () => {
      throw new Error("net");
    });
    await expect(fetchHeaderAccount(boom)).resolves.toBeNull();
  });
});
