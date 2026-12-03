import { describe, expect, it } from "vitest";
import { cs } from "@/lib/i18n/cs";
import { eventFeeOverrideSchema, eventFormSchema, venueFormSchema } from "./events";
import { fieldErrors } from "./form";

const v = cs.eventValidation;
const base = {
  name: "  Letní párty ",
  startsAt: "2026-07-15T20:00",
  totalCapacity: "500",
};
const errorsOf = (input: Record<string, unknown>) => {
  const r = eventFormSchema.safeParse(input);
  return r.success ? null : fieldErrors(r.error);
};

describe("eventFormSchema", () => {
  it("minimální vstup: ořízne název, časy → Date (UTC), výchozí hodnoty", () => {
    const r = eventFormSchema.parse(base);
    expect(r.name).toBe("Letní párty");
    expect(r.startsAt.toISOString()).toBe("2026-07-15T18:00:00.000Z");
    expect(r).toMatchObject({
      description: null,
      venueId: null,
      endsAt: null,
      doorsAt: null,
      totalCapacity: 500,
      requireHolderNames: false,
      requireAge18: false,
      allowTransfers: false,
      transferCutoffHours: 0,
    });
  });

  it("plný vstup včetně checkboxů a uzávěrky", () => {
    const r = eventFormSchema.parse({
      ...base,
      description: "Popis",
      venueId: "11111111-1111-4111-8111-111111111111",
      doorsAt: "2026-07-15T19:00",
      endsAt: "2026-07-16T02:00",
      requireAge18: "on",
      allowTransfers: "true",
      transferCutoffHours: "24",
    });
    expect(r).toMatchObject({
      requireAge18: true,
      allowTransfers: true,
      requireHolderNames: false,
      transferCutoffHours: 24,
    });
    expect(r.endsAt?.toISOString()).toBe("2026-07-16T00:00:00.000Z");
  });

  it("doors_at ≤ starts_at < ends_at (hranice)", () => {
    expect(errorsOf({ ...base, doorsAt: "2026-07-15T20:00" })).toBeNull();
    expect(errorsOf({ ...base, doorsAt: "2026-07-15T20:01" })?.doorsAt).toBe(v.doorsAfterStart);
    expect(errorsOf({ ...base, endsAt: "2026-07-15T20:00" })?.endsAt).toBe(v.endBeforeStart);
    expect(errorsOf({ ...base, endsAt: "2026-07-15T19:59" })?.endsAt).toBe(v.endBeforeStart);
    expect(errorsOf({ ...base, endsAt: "2026-07-15T20:01" })).toBeNull();
  });

  it("neplatné vstupy → česká chyba u pole", () => {
    expect(errorsOf({ ...base, name: "  " })?.name).toBe(v.eventName);
    expect(errorsOf({ ...base, name: "x".repeat(121) })?.name).toBe(v.eventName);
    expect(errorsOf({ ...base, description: "x".repeat(5001) })?.description).toBe(v.description);
    expect(errorsOf({ ...base, venueId: "neni-uuid" })?.venueId).toBe(v.venueId);
    expect(errorsOf({ ...base, startsAt: "" })?.startsAt).toBe(v.startsAt);
    expect(errorsOf({ ...base, startsAt: "15.7.2026 20:00" })?.startsAt).toBe(v.startsAt);
    expect(errorsOf({ ...base, endsAt: "blbost" })?.endsAt).toBe(v.dateTime);
    expect(errorsOf({ ...base, startsAt: "2026-03-29T02:30" })?.startsAt).toBe(v.dateTimeGap);
    expect(errorsOf({ name: "X", startsAt: "2026-07-15T20:00" })?.totalCapacity).toBe(v.totalCapacity);
  });

  it("kapacita 1–1 000 000, jen celá čísla", () => {
    for (const ok of ["1", "1000000"]) expect(errorsOf({ ...base, totalCapacity: ok })).toBeNull();
    for (const bad of ["0", "1000001", "-5", "1,5", "10.0", "abc", "", "1 000"]) {
      expect(errorsOf({ ...base, totalCapacity: bad })?.totalCapacity, bad).toBe(v.totalCapacity);
    }
  });

  it("uzávěrka převodů 0–168 hodin", () => {
    expect(errorsOf({ ...base, transferCutoffHours: "168" })).toBeNull();
    expect(errorsOf({ ...base, transferCutoffHours: "0" })).toBeNull();
    expect(errorsOf({ ...base, transferCutoffHours: "169" })?.transferCutoffHours).toBe(v.transferCutoffHours);
    expect(errorsOf({ ...base, transferCutoffHours: "-1" })?.transferCutoffHours).toBe(v.transferCutoffHours);
  });

  it("pole mimo schéma (slug, status, fee override, org) se zahodí", () => {
    const r = eventFormSchema.parse({
      ...base,
      slug: "hack",
      status: "published",
      feeOverrideBps: "0",
      organizationId: "x",
    });
    expect(Object.keys(r).sort()).toEqual(
      [
        "allowTransfers",
        "description",
        "doorsAt",
        "endsAt",
        "name",
        "requireAge18",
        "requireHolderNames",
        "startsAt",
        "totalCapacity",
        "transferCutoffHours",
        "venueId",
      ].sort(),
    );
  });
});

describe("eventFeeOverrideSchema", () => {
  it("procenta → bps, prázdné = null (poplatek organizace)", () => {
    expect(eventFeeOverrideSchema.parse({ feeOverridePercent: "7,5" })).toEqual({ feeOverrideBps: 750 });
    expect(eventFeeOverrideSchema.parse({ feeOverridePercent: "0" })).toEqual({ feeOverrideBps: 0 });
    expect(eventFeeOverrideSchema.parse({ feeOverridePercent: "100" })).toEqual({ feeOverrideBps: 10_000 });
    expect(eventFeeOverrideSchema.parse({ feeOverridePercent: "" })).toEqual({ feeOverrideBps: null });
    expect(eventFeeOverrideSchema.parse({})).toEqual({ feeOverrideBps: null });
  });

  it("nad 100 %, záporné a nečíselné → chyba", () => {
    for (const bad of ["100,01", "101", "-1", "abc", "5,555"]) {
      expect(eventFeeOverrideSchema.safeParse({ feeOverridePercent: bad }).success, bad).toBe(false);
    }
  });
});

describe("venueFormSchema", () => {
  it("název povinný, kapacita volitelná 0–1 000 000", () => {
    expect(venueFormSchema.parse({ name: " Roxy ", city: "Praha" })).toEqual({
      name: "Roxy",
      address: null,
      city: "Praha",
      capacity: null,
    });
    expect(venueFormSchema.parse({ name: "X", capacity: "0" }).capacity).toBe(0);
    expect(venueFormSchema.safeParse({ name: "" }).success).toBe(false);
    expect(venueFormSchema.safeParse({ name: "X", capacity: "1000001" }).success).toBe(false);
    expect(venueFormSchema.safeParse({ name: "X", address: "x".repeat(201) }).success).toBe(false);
  });
});
