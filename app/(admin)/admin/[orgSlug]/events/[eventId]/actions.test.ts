import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireOrgRoleBySlug: vi.fn(),
  transaction: vi.fn(),
  createTicketType: vi.fn(),
  updateTicketType: vi.fn(),
  deleteTicketType: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({ requireOrgRoleBySlug: m.requireOrgRoleBySlug }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ transaction: m.transaction }) }));
vi.mock("@/lib/inventory/capacity", () => ({
  createTicketType: m.createTicketType,
  updateTicketType: m.updateTicketType,
  deleteTicketType: m.deleteTicketType,
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));

import { createTicketTypeAction, deleteTicketTypeAction, updateTicketTypeAction } from "./actions";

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
