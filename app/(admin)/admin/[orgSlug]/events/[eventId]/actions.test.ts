import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireOrgRoleBySlug: vi.fn(),
  transaction: vi.fn(),
  createTicketType: vi.fn(),
  updateTicketType: vi.fn(),
  deleteTicketType: vi.fn(),
  createWave: vi.fn(),
  updateWave: vi.fn(),
  deleteWave: vi.fn(),
  reorderWaves: vi.fn(),
  createPromo: vi.fn(),
  updatePromo: vi.fn(),
  deletePromo: vi.fn(),
  endPromo: vi.fn(),
  publishEvent: vi.fn(),
  unpublishEvent: vi.fn(),
  setEventCover: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({ requireOrgRoleBySlug: m.requireOrgRoleBySlug }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ transaction: m.transaction }) }));
vi.mock("@/lib/inventory/capacity", () => ({
  createTicketType: m.createTicketType,
  updateTicketType: m.updateTicketType,
  deleteTicketType: m.deleteTicketType,
}));
vi.mock("@/lib/pricing/waves", () => ({
  createWave: m.createWave,
  updateWave: m.updateWave,
  deleteWave: m.deleteWave,
  reorderWaves: m.reorderWaves,
}));
vi.mock("@/lib/promo/service", () => ({
  createPromo: m.createPromo,
  updatePromo: m.updatePromo,
  deletePromo: m.deletePromo,
  endPromo: m.endPromo,
}));
vi.mock("@/lib/events/publish", () => ({ publishEvent: m.publishEvent, unpublishEvent: m.unpublishEvent }));
vi.mock("@/lib/storage/event-cover", () => ({ MAX_COVER_BYTES: 4 * 1024 * 1024, setEventCover: m.setEventCover }));
vi.mock("@/lib/storage/supabase-cover-storage", () => ({ createSupabaseCoverStorage: () => "storage" }));
vi.mock("@/lib/contracts/documents", () => ({ loadCurrentContracts: () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));

import {
  createPromoAction,
  createTicketTypeAction,
  deletePromoAction,
  endPromoAction,
  updatePromoAction,
  createWaveAction,
  deleteTicketTypeAction,
  deleteWaveAction,
  publishEventAction,
  unpublishEventAction,
  uploadEventCoverAction,
  reorderWavesAction,
  updateTicketTypeAction,
  updateWaveAction,
} from "./actions";

const GUARD_ORG = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c3333";
const ACTOR = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c4444";
const ID = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c5555";

const form = (over: Record<string, string> = {}): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    name: "Stání",
    vatPercent: "12",
    totalCapacity: "10",
    maxPerOrder: "10",
    organizationId: "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c9999",
    ...over,
  }))
    f.set(k, v);
  return f;
};

const waveForm = (over: Record<string, string> = {}): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ priceCzk: "499", startsAt: "2030-01-01T10:00", ...over })) f.set(k, v);
  return f;
};

const promoForm = (over: Record<string, string> = {}, ticketTypeIds: string[] = []): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ code: "leto", type: "percent", value: "10", ...over })) f.set(k, v);
  for (const id of ticketTypeIds) f.append("ticketTypeIds", id);
  return f;
};

const coverForm = (data: Uint8Array<ArrayBuffer> | null, name = "plakat.jpg"): FormData => {
  const f = new FormData();
  if (data) f.set("cover", new File([data], name, { type: "image/jpeg" }));
  return f;
};

const publishForm = (over: Record<string, string | null> = {}): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ confirmVat: "on", confirmBilling: "on", ...over })) if (v !== null) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn("tx"));
});

describe("ticket type actions: guard první, door neprojde", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockRejectedValue(new Error("forbidden"));
  });

  it.each([
    ["create", () => createTicketTypeAction("org", ID, {}, form())],
    ["update", () => updateTicketTypeAction("org", ID, {}, form())],
    ["delete", () => deleteTicketTypeAction("org", ID)],
    ["createWave", () => createWaveAction("org", ID, {}, waveForm())],
    ["updateWave", () => updateWaveAction("org", ID, {}, waveForm())],
    ["deleteWave", () => deleteWaveAction("org", ID)],
    ["createPromo", () => createPromoAction("org", ID, {}, promoForm())],
    ["updatePromo", () => updatePromoAction("org", ID, {}, promoForm())],
    ["deletePromo", () => deletePromoAction("org", ID)],
    ["endPromo", () => endPromoAction("org", ID)],
    ["reorderWaves", () => reorderWavesAction("org", { ticketTypeId: ID, waveIds: [ID] })],
    ["publish", () => publishEventAction("org", ID, {}, publishForm())],
    ["unpublish", () => unpublishEventAction("org", ID)],
    ["uploadCover", () => uploadEventCoverAction("org", ID, {}, coverForm(new Uint8Array([0xff, 0xd8, 0xff])))],
  ])("%s → throw, bez transakce", async (_n, run) => {
    await expect(run()).rejects.toThrow("forbidden");
    expect(m.requireOrgRoleBySlug).toHaveBeenCalledWith("org", ["owner", "staff"]);
    expect(m.transaction).not.toHaveBeenCalled();
  });
});

describe("ticket type actions: staff", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockResolvedValue({ user: { id: ACTOR }, org: { id: GUARD_ORG, slug: "org" }, role: "staff" });
  });

  it("create: orgId z guardu, DPH v bps", async () => {
    m.createTicketType.mockResolvedValue({ ok: true, id: ID });
    const r = await createTicketTypeAction("org", ID, {}, form());
    expect(r.ok).toBe(true);
    expect(m.createTicketType.mock.calls[0]?.[1]).toMatchObject({
      orgId: GUARD_ORG,
      eventId: ID,
      actorId: ACTOR,
      input: { vatRateBps: 1200, totalCapacity: 10 },
    });
  });

  it("update: snížení pod prodané → věta s počtem u pole kapacity", async () => {
    m.updateTicketType.mockResolvedValue({ ok: false, reason: "capacity_below_used", used: 7 });
    const r = await updateTicketTypeAction("org", ID, {}, form({ totalCapacity: "5" }));
    expect(r.fieldErrors?.totalCapacity).toBe("Kapacitu nejde snížit pod prodané a rezervované (7).");
  });

  it("neplatný vstup → bez transakce", async () => {
    const r = await createTicketTypeAction("org", ID, {}, form({ maxPerOrder: "51" }));
    expect(r.fieldErrors).toHaveProperty("maxPerOrder");
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("delete: promo_exclusive → srozumitelná chyba", async () => {
    m.deleteTicketType.mockResolvedValue({ ok: false, reason: "promo_exclusive" });
    const r = await deleteTicketTypeAction("org", ID);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("promo") });
  });
});

describe("wave actions: staff", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockResolvedValue({ user: { id: ACTOR }, org: { id: GUARD_ORG, slug: "org" }, role: "staff" });
  });

  it("createWave: cena v haléřích, orgId z guardu", async () => {
    m.createWave.mockResolvedValue({ ok: true, id: ID });
    expect((await createWaveAction("org", ID, {}, waveForm())).ok).toBe(true);
    expect(m.createWave.mock.calls[0]?.[1]).toMatchObject({ orgId: GUARD_ORG, ticketTypeId: ID, input: { price: 49_900 } });
  });

  it("createWave: cena pod 15 Kč → chyba pole, bez transakce", async () => {
    const r = await createWaveAction("org", ID, {}, waveForm({ priceCzk: "14,99" }));
    expect(r.fieldErrors).toHaveProperty("priceCzk");
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("updateWave: wave_locked → věta", async () => {
    m.updateWave.mockResolvedValue({ ok: false, reason: "wave_locked" });
    const r = await updateWaveAction("org", ID, {}, waveForm());
    expect(r.error).toBe("Cenu a začátek vlny nejde po prvním prodeji nebo rezervaci změnit.");
  });

  it("reorderWaves: duplicitní id → chyba bez transakce", async () => {
    const r = await reorderWavesAction("org", { ticketTypeId: ID, waveIds: [ID, ID] });
    expect(r.ok).toBe(false);
    expect(m.transaction).not.toHaveBeenCalled();
  });
});

describe("promo actions: staff", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockResolvedValue({ user: { id: ACTOR }, org: { id: GUARD_ORG, slug: "org" }, role: "staff" });
  });

  it("createPromo: kód velkými písmeny, procenta v bps, víc kategorií přes getAll", async () => {
    m.createPromo.mockResolvedValue({ ok: true, id: ID });
    const other = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c6666";
    expect((await createPromoAction("org", ID, {}, promoForm({}, [ID, other]))).ok).toBe(true);
    expect(m.createPromo.mock.calls[0]?.[1]).toMatchObject({
      orgId: GUARD_ORG,
      eventId: ID,
      input: { code: "LETO", value: 1000, ticketTypeIds: [ID, other] },
    });
  });

  it("createPromo: duplicitní kód → věta u pole code", async () => {
    m.createPromo.mockResolvedValue({ ok: false, reason: "duplicate_code", code: "LETO" });
    const r = await createPromoAction("org", ID, {}, promoForm());
    expect(r.fieldErrors?.code).toBe("Kód LETO už v této akci existuje.");
  });

  it("createPromo: neplatný kód → bez transakce", async () => {
    const r = await createPromoAction("org", ID, {}, promoForm({ code: "ab" }));
    expect(r.fieldErrors).toHaveProperty("code");
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("deletePromo: použitý → nabídne ukončení", async () => {
    m.deletePromo.mockResolvedValue({ ok: false, reason: "in_use" });
    expect(await deletePromoAction("org", ID)).toEqual({ ok: false, error: expect.stringContaining("ukončit") });
  });
});

describe("publish actions: staff", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockResolvedValue({ user: { id: ACTOR }, org: { id: GUARD_ORG, slug: "org" }, role: "staff" });
    m.publishEvent.mockResolvedValue({ ok: true });
    m.unpublishEvent.mockResolvedValue({ ok: true });
  });

  it("publish: orgId a actor z guardu, eventId z argumentu", async () => {
    expect(await publishEventAction("org", ID, {}, publishForm({ organizationId: ID }))).toMatchObject({ ok: true });
    expect(m.publishEvent).toHaveBeenCalledWith("tx", expect.objectContaining({ orgId: GUARD_ORG, eventId: ID, actorId: ACTOR }));
  });

  it.each(["confirmVat", "confirmBilling"])("publish bez %s → chyba bez transakce", async (field) => {
    expect(await publishEventAction("org", ID, {}, publishForm({ [field]: null }))).toEqual({
      error: "Před zveřejněním potvrďte sazbu DPH a fakturační údaje.",
    });
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("publish: neplatné id → bez transakce; checklist nesplněn → věta", async () => {
    expect((await publishEventAction("org", "x", {}, publishForm())).error).toBe("Akce nebyla nalezena.");
    expect(m.transaction).not.toHaveBeenCalled();
    m.publishEvent.mockResolvedValue({ ok: false, reason: "checklist", missing: [{ key: "stripe", href: "/x" }] });
    expect((await publishEventAction("org", ID, {}, publishForm())).error).toMatch(/kontrole/);
  });

  it("unpublish: has_sales → věta", async () => {
    m.unpublishEvent.mockResolvedValue({ ok: false, reason: "has_sales" });
    expect(await unpublishEventAction("org", ID)).toEqual({
      ok: false,
      error: "Akci s prodanými nebo rezervovanými vstupenkami nejde vrátit do konceptu.",
    });
    expect(m.unpublishEvent).toHaveBeenCalledWith("tx", { orgId: GUARD_ORG, eventId: ID, actorId: ACTOR });
  });
});

describe("uploadEventCoverAction: staff", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockResolvedValue({ user: { id: ACTOR }, org: { id: GUARD_ORG, slug: "org" }, role: "staff" });
    m.setEventCover.mockResolvedValue({ ok: true, path: `${GUARD_ORG}/${ID}/x.jpg` });
  });

  it("orgId z guardu, bajty souboru předané službě", async () => {
    const f = coverForm(new Uint8Array([0xff, 0xd8, 0xff, 1]));
    f.set("organizationId", ID);
    expect(await uploadEventCoverAction("org", ID, {}, f)).toMatchObject({ ok: true });
    const [, storage, params] = m.setEventCover.mock.calls[0] ?? [];
    expect(storage).toBe("storage");
    expect(params).toMatchObject({ orgId: GUARD_ORG, eventId: ID, actorId: ACTOR });
    expect(Array.from((params as { bytes: Uint8Array }).bytes)).toEqual([0xff, 0xd8, 0xff, 1]);
  });

  it("bez souboru / prázdný soubor / nad 4 MB → chyba bez volání služby", async () => {
    expect((await uploadEventCoverAction("org", ID, {}, coverForm(null))).error).toBe("Vyberte soubor s plakátem.");
    expect((await uploadEventCoverAction("org", ID, {}, coverForm(new Uint8Array()))).error).toBe("Vyberte soubor s plakátem.");
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    expect((await uploadEventCoverAction("org", ID, {}, coverForm(big))).error).toBe("Plakát může mít nejvýš 4 MB.");
    expect(m.setEventCover).not.toHaveBeenCalled();
  });

  it("neplatný typ ze služby → věta; výjimka úložiště → obecná chyba", async () => {
    m.setEventCover.mockResolvedValueOnce({ ok: false, reason: "invalid_type" });
    expect((await uploadEventCoverAction("org", ID, {}, coverForm(new Uint8Array([1])))).error).toMatch(/JPEG, PNG nebo WebP/);
    m.setEventCover.mockRejectedValueOnce(new Error("down"));
    expect((await uploadEventCoverAction("org", ID, {}, coverForm(new Uint8Array([1])))).error).toMatch(/nepodařilo nahrát/);
  });
});
