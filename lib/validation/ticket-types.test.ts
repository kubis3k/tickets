import { describe, expect, it } from "vitest";
import { cs } from "@/lib/i18n/cs";
import { fieldErrors } from "./form";
import { ticketTypeFormSchema } from "./ticket-types";

const v = cs.eventValidation;
const base = { name: "Early bird", vatPercent: "12", totalCapacity: "100", maxPerOrder: "10" };
const errorsOf = (input: Record<string, unknown>) => {
  const r = ticketTypeFormSchema.safeParse(input);
  return r.success ? null : fieldErrors(r.error);
};

describe("ticketTypeFormSchema", () => {
  it("DPH v % → bps, výstup má jen DB pole", () => {
    expect(ticketTypeFormSchema.parse(base)).toEqual({
      name: "Early bird",
      description: null,
      vatRateBps: 1200,
      totalCapacity: 100,
      maxPerOrder: 10,
    });
  });

  it("DPH 0–100 % s max. 2 desetinnými místy", () => {
    expect(ticketTypeFormSchema.parse({ ...base, vatPercent: "0" }).vatRateBps).toBe(0);
    expect(ticketTypeFormSchema.parse({ ...base, vatPercent: "100" }).vatRateBps).toBe(10_000);
    expect(ticketTypeFormSchema.parse({ ...base, vatPercent: "12,5" }).vatRateBps).toBe(1250);
    for (const bad of ["100,01", "-1", "12,345", "dvanáct", ""]) {
      expect(errorsOf({ ...base, vatPercent: bad })?.vatPercent, bad).toBe(v.vatPercent);
    }
  });

  it("max_per_order 1–50", () => {
    expect(errorsOf({ ...base, maxPerOrder: "1" })).toBeNull();
    expect(errorsOf({ ...base, maxPerOrder: "50" })).toBeNull();
    for (const bad of ["0", "51", "2,5", ""]) {
      expect(errorsOf({ ...base, maxPerOrder: bad })?.maxPerOrder, bad).toBe(v.maxPerOrder);
    }
  });

  it("kapacita 1–1 000 000, název 1–120 znaků", () => {
    expect(errorsOf({ ...base, totalCapacity: "0" })?.totalCapacity).toBe(v.totalCapacity);
    expect(errorsOf({ ...base, totalCapacity: "1000001" })?.totalCapacity).toBe(v.totalCapacity);
    expect(errorsOf({ ...base, name: "" })?.name).toBe(v.ticketTypeName);
    expect(errorsOf({ ...base, description: "x".repeat(2001) })?.description).toBe(v.ticketTypeDescription);
  });

  it("sort, organizationId a eventId ze vstupu se zahodí", () => {
    const r = ticketTypeFormSchema.parse({ ...base, sort: "5", organizationId: "x", eventId: "y" });
    expect(Object.keys(r).sort()).toEqual(["description", "maxPerOrder", "name", "totalCapacity", "vatRateBps"]);
  });
});
