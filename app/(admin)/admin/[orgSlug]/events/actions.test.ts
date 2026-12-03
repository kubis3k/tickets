import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireOrgRoleBySlug: vi.fn(),
  requirePlatformAdmin: vi.fn(),
  transaction: vi.fn(),
  createDraftEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteDraftEvent: vi.fn(),
  setEventFeeOverride: vi.fn(),
  upsertVenue: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireOrgRoleBySlug: m.requireOrgRoleBySlug,
  requirePlatformAdmin: m.requirePlatformAdmin,
}));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ transaction: m.transaction }) }));
vi.mock("@/lib/events/service", () => ({
  createDraftEvent: m.createDraftEvent,
  updateEvent: m.updateEvent,
  deleteDraftEvent: m.deleteDraftEvent,
  setEventFeeOverride: m.setEventFeeOverride,
}));
vi.mock("@/lib/events/venues", () => ({ upsertVenue: m.upsertVenue }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

import {
  createEventAction,
  deleteDraftEventAction,
  setEventFeeOverrideAction,
  updateEventAction,
  upsertVenueAction,
} from "./actions";

const GUARD_ORG = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c3333";
const ACTOR = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c4444";
const EVENT = "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c5555";

const eventForm = (over: Record<string, string> = {}): FormData => {
  const f = new FormData();
  const values: Record<string, string> = {
    name: "Koncert",
    startsAt: "2030-07-01T20:00",
    endsAt: "2030-07-01T23:00",
    totalCapacity: "100",
    organizationId: "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c9999",
    feeOverridePercent: "0",
    ...over,
  };
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};

const nothingWritten = (): void => {
  expect(m.transaction).not.toHaveBeenCalled();
  expect(m.createDraftEvent).not.toHaveBeenCalled();
  expect(m.updateEvent).not.toHaveBeenCalled();
  expect(m.deleteDraftEvent).not.toHaveBeenCalled();
  expect(m.setEventFeeOverride).not.toHaveBeenCalled();
  expect(m.upsertVenue).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  m.transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn("tx"));
});

describe("event actions: guard je první (door / ne-člen neprojde)", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockRejectedValue(new Error("forbidden"));
    m.requirePlatformAdmin.mockRejectedValue(new Error("forbidden"));
  });

  it.each([
    ["createEventAction", () => createEventAction("org", {}, eventForm())],
    ["updateEventAction", () => updateEventAction("org", EVENT, {}, eventForm())],
    ["deleteDraftEventAction", () => deleteDraftEventAction("org", EVENT)],
    ["upsertVenueAction", () => upsertVenueAction("org", null, {}, eventForm())],
  ])("%s: role owner/staff, door → throw, nic nezapsáno", async (_name, run) => {
    await expect(run()).rejects.toThrow("forbidden");
    expect(m.requireOrgRoleBySlug).toHaveBeenCalledWith("org", ["owner", "staff"]);
    nothingWritten();
  });

  it("setEventFeeOverrideAction: jen platform admin", async () => {
    await expect(setEventFeeOverrideAction("org", EVENT, {}, eventForm())).rejects.toThrow("forbidden");
    expect(m.requirePlatformAdmin).toHaveBeenCalled();
    expect(m.requireOrgRoleBySlug).not.toHaveBeenCalled();
    nothingWritten();
  });
});

describe("event actions: staff smí, organizace z guardu", () => {
  beforeEach(() => {
    m.requireOrgRoleBySlug.mockResolvedValue({
      user: { id: ACTOR },
      org: { id: GUARD_ORG, slug: "org" },
      role: "staff",
    });
  });

  it("createEventAction: orgId z guardu, fee pole se ignoruje, přesměruje na detail", async () => {
    m.createDraftEvent.mockResolvedValue({ ok: true, id: EVENT, slug: "koncert" });
    await createEventAction("org", {}, eventForm());
    const call = m.createDraftEvent.mock.calls[0]?.[1];
    expect(call.orgId).toBe(GUARD_ORG);
    expect(call.actorId).toBe(ACTOR);
    expect(call.input).not.toHaveProperty("feeOverrideBps");
    expect(call.input).not.toHaveProperty("organizationId");
    expect(m.redirect).toHaveBeenCalledWith(`/admin/org/events/${EVENT}`);
  });

  it("createEventAction s novým místem: místo i akce v jedné transakci", async () => {
    m.upsertVenue.mockResolvedValue({ ok: true, id: "3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c7777", changed: true });
    m.createDraftEvent.mockResolvedValue({ ok: true, id: EVENT, slug: "koncert" });
    await createEventAction("org", {}, eventForm({ venueName: "Lucerna", venueCity: "Praha" }));
    expect(m.transaction).toHaveBeenCalledTimes(1);
    expect(m.upsertVenue.mock.calls[0]?.[1]).toMatchObject({ orgId: GUARD_ORG, venueId: null });
    expect(m.createDraftEvent.mock.calls[0]?.[1].input.venueId).toBe("3f9f1c1e-6a0e-4d6c-9a52-0b1f0a3c7777");
  });

  it("neplatný formulář → chyby polí, nic nezapsáno", async () => {
    const r = await createEventAction("org", {}, eventForm({ name: "", totalCapacity: "0" }));
    expect(r.fieldErrors).toHaveProperty("name");
    expect(r.fieldErrors).toHaveProperty("totalCapacity");
    nothingWritten();
  });

  it("updateEventAction: neplatné id → chyba bez transakce", async () => {
    const r = await updateEventAction("org", "x", {}, eventForm());
    expect(r.error).toBeDefined();
    nothingWritten();
  });

  it("updateEventAction: kapacita pod součtem kategorií → hláška s číslem", async () => {
    m.updateEvent.mockResolvedValue({ ok: false, reason: "capacity_below_categories", sum: 60 });
    const r = await updateEventAction("org", EVENT, {}, eventForm());
    expect(m.updateEvent.mock.calls[0]?.[1]).toMatchObject({ orgId: GUARD_ORG, eventId: EVENT });
    expect(r.fieldErrors?.totalCapacity).toContain("60");
  });

  it("deleteDraftEventAction: not_found / not_deletable → chyba", async () => {
    m.deleteDraftEvent.mockResolvedValue({ ok: false, reason: "not_deletable" });
    const r = await deleteDraftEventAction("org", EVENT);
    expect(r.ok).toBe(false);
    expect(m.deleteDraftEvent.mock.calls[0]?.[1]).toEqual({ orgId: GUARD_ORG, eventId: EVENT, actorId: ACTOR });
  });
});

describe("setEventFeeOverrideAction", () => {
  it("platform admin: slug z URL, prázdné pole = null", async () => {
    m.requirePlatformAdmin.mockResolvedValue({ id: ACTOR });
    m.setEventFeeOverride.mockResolvedValue({ ok: true, changed: true });
    const f = new FormData();
    f.set("feeOverridePercent", "");
    const r = await setEventFeeOverrideAction("org", EVENT, {}, f);
    expect(r.ok).toBe(true);
    expect(m.setEventFeeOverride.mock.calls[0]?.[1]).toEqual({
      orgSlug: "org",
      eventId: EVENT,
      actorId: ACTOR,
      feeOverrideBps: null,
    });
  });
});
