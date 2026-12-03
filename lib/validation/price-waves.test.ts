import { describe, expect, it } from "vitest";
import { cs } from "@/lib/i18n/cs";
import { fieldErrors } from "./form";
import { priceWaveFormSchema, reorderWavesSchema } from "./price-waves";

const v = cs.eventValidation;
const base = { priceCzk: "299", startsAt: "2026-06-01T10:00" };
const errorsOf = (input: Record<string, unknown>) => {
  const r = priceWaveFormSchema.safeParse(input);
  return r.success ? null : fieldErrors(r.error);
};

describe("priceWaveFormSchema", () => {
  it("cena v Kč → haléře, volitelné pole null", () => {
    const r = priceWaveFormSchema.parse(base);
    expect(r).toMatchObject({ price: 29_900, endsAt: null, capacity: null });
    expect(r.startsAt.toISOString()).toBe("2026-06-01T08:00:00.000Z");
  });

  it("cena 15–100 000 Kč (hranice na haléř)", () => {
    expect(priceWaveFormSchema.parse({ ...base, priceCzk: "15" }).price).toBe(1_500);
    expect(priceWaveFormSchema.parse({ ...base, priceCzk: "100000" }).price).toBe(10_000_000);
    expect(priceWaveFormSchema.parse({ ...base, priceCzk: "1 299,90" }).price).toBe(129_990);
    for (const bad of ["14,99", "0", "100000,01", "100 001", "-299", "299,999", "zdarma", ""]) {
      expect(errorsOf({ ...base, priceCzk: bad })?.priceCzk, bad).toBe(v.wavePrice);
    }
  });

  it("starts_at < ends_at (shodné časy odmítnuty)", () => {
    expect(errorsOf({ ...base, endsAt: "2026-06-01T10:01" })).toBeNull();
    expect(errorsOf({ ...base, endsAt: "2026-06-01T10:00" })?.endsAt).toBe(v.waveEndBeforeStart);
    expect(errorsOf({ ...base, endsAt: "2026-05-31T10:00" })?.endsAt).toBe(v.waveEndBeforeStart);
  });

  it("kapacita vlny 1–1 000 000 nebo prázdná", () => {
    expect(priceWaveFormSchema.parse({ ...base, capacity: "" }).capacity).toBeNull();
    expect(priceWaveFormSchema.parse({ ...base, capacity: "50" }).capacity).toBe(50);
    for (const bad of ["0", "1000001", "1,5", "-1"]) {
      expect(errorsOf({ ...base, capacity: bad })?.capacity, bad).toBe(v.waveCapacity);
    }
  });

  it("neplatné datum začátku / neexistující čas při změně na letní čas", () => {
    expect(errorsOf({ ...base, startsAt: "" })?.startsAt).toBe(v.waveStartsAt);
    expect(errorsOf({ ...base, startsAt: "2026-03-29T02:15" })?.startsAt).toBe(v.dateTimeGap);
  });

  it("sold_count, reserved_count a sort ze vstupu se zahodí", () => {
    const r = priceWaveFormSchema.parse({ ...base, soldCount: "9", reservedCount: "9", sort: "3" });
    expect(Object.keys(r).sort()).toEqual(["capacity", "endsAt", "price", "startsAt"]);
  });
});

describe("reorderWavesSchema", () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const b = "22222222-2222-4222-8222-222222222222";
  it("přijme unikátní id, odmítne duplicity, prázdné a neplatné", () => {
    expect(reorderWavesSchema.safeParse({ ticketTypeId: a, waveIds: [a, b] }).success).toBe(true);
    expect(reorderWavesSchema.safeParse({ ticketTypeId: a, waveIds: [a, a] }).success).toBe(false);
    expect(reorderWavesSchema.safeParse({ ticketTypeId: a, waveIds: [] }).success).toBe(false);
    expect(reorderWavesSchema.safeParse({ ticketTypeId: a, waveIds: ["x"] }).success).toBe(false);
    expect(reorderWavesSchema.safeParse({ ticketTypeId: "x", waveIds: [a] }).success).toBe(false);
  });
});
