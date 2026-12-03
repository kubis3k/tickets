import { describe, expect, it } from "vitest";
import { cs } from "@/lib/i18n/cs";
import { fieldErrors } from "./form";
import { normalizePromoCode, promoCodeFormSchema } from "./promo-codes";

const v = cs.eventValidation;
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const percent = { code: "jaro10", type: "percent", value: "10" };
const fixed = { code: "SLEVA100", type: "fixed", value: "100" };
const errorsOf = (input: Record<string, unknown>) => {
  const r = promoCodeFormSchema.safeParse(input);
  return r.success ? null : fieldErrors(r.error);
};

describe("normalizePromoCode", () => {
  it("ořízne a převede na velká písmena", () => {
    expect(normalizePromoCode("  abc-1_x ")).toBe("ABC-1_X");
  });
});

describe("promoCodeFormSchema", () => {
  it("percent: kód velkými písmeny, hodnota v bps, výchozí hodnoty", () => {
    expect(promoCodeFormSchema.parse(percent)).toEqual({
      code: "JARO10",
      type: "percent",
      value: 1000,
      maxUses: null,
      validFrom: null,
      validTo: null,
      ticketTypeIds: [],
    });
  });

  it("fixed: hodnota v haléřích", () => {
    expect(promoCodeFormSchema.parse(fixed).value).toBe(10_000);
    expect(promoCodeFormSchema.parse({ ...fixed, value: "99,90" }).value).toBe(9_990);
  });

  it("percent 0,01–100 %", () => {
    expect(promoCodeFormSchema.parse({ ...percent, value: "0,01" }).value).toBe(1);
    expect(promoCodeFormSchema.parse({ ...percent, value: "100" }).value).toBe(10_000);
    for (const bad of ["0", "100,01", "101", "-5", "abc", "", "5,555"]) {
      expect(errorsOf({ ...percent, value: bad })?.value, bad).toBe(v.promoPercent);
    }
  });

  it("fixed 0,01–100 000 Kč", () => {
    expect(promoCodeFormSchema.parse({ ...fixed, value: "0,01" }).value).toBe(1);
    expect(promoCodeFormSchema.parse({ ...fixed, value: "100000" }).value).toBe(10_000_000);
    for (const bad of ["0", "100000,01", "100001", "-1", "x", ""]) {
      expect(errorsOf({ ...fixed, value: bad })?.value, bad).toBe(v.promoFixed);
    }
  });

  it("stejná hodnota jinak podle typu: 150 je platné jen jako fixed", () => {
    expect(errorsOf({ ...percent, value: "150" })?.value).toBe(v.promoPercent);
    expect(errorsOf({ ...fixed, value: "150" })).toBeNull();
  });

  it("formát kódu 3–32 znaků A–Z, 0–9, _ a -", () => {
    for (const ok of ["abc", "A".repeat(32), "a_b-c"]) expect(errorsOf({ ...percent, code: ok }), ok).toBeNull();
    for (const bad of ["ab", "A".repeat(33), "má mezeru", "čaj", "a.b", ""]) {
      expect(errorsOf({ ...percent, code: bad })?.code, bad).toBe(v.promoCode);
    }
  });

  it("typ jen percent | fixed", () => {
    expect(errorsOf({ ...percent, type: "free" })?.type).toBe(v.promoType);
    expect(errorsOf({ code: "ABC", value: "5" })?.type).toBe(v.promoType);
  });

  it("max použití 1–1 000 000 nebo prázdné", () => {
    expect(promoCodeFormSchema.parse({ ...percent, maxUses: "" }).maxUses).toBeNull();
    expect(promoCodeFormSchema.parse({ ...percent, maxUses: "100" }).maxUses).toBe(100);
    for (const bad of ["0", "1000001", "-1", "1,5"]) {
      expect(errorsOf({ ...percent, maxUses: bad })?.maxUses, bad).toBe(v.promoMaxUses);
    }
  });

  it("platnost: valid_to musí být po valid_from", () => {
    const r = promoCodeFormSchema.parse({ ...percent, validFrom: "2026-06-01T00:00", validTo: "2026-06-30T23:59" });
    expect(r.validFrom?.toISOString()).toBe("2026-05-31T22:00:00.000Z");
    expect(errorsOf({ ...percent, validFrom: "2026-06-01T00:00", validTo: "2026-06-01T00:00" })?.validTo).toBe(
      v.promoValidTo,
    );
    expect(errorsOf({ ...percent, validTo: "2026-06-01T00:00" })).toBeNull();
  });

  it("kategorie: pole UUID, jedna hodnota, duplicity a neplatné id odmítnuty", () => {
    expect(promoCodeFormSchema.parse({ ...percent, ticketTypeIds: [T1, T2] }).ticketTypeIds).toEqual([T1, T2]);
    expect(promoCodeFormSchema.parse({ ...percent, ticketTypeIds: T1 }).ticketTypeIds).toEqual([T1]);
    expect(promoCodeFormSchema.parse({ ...percent, ticketTypeIds: "" }).ticketTypeIds).toEqual([]);
    expect(errorsOf({ ...percent, ticketTypeIds: [T1, T1] })?.ticketTypeIds).toBe(v.promoTicketTypes);
    expect(errorsOf({ ...percent, ticketTypeIds: ["x"] })?.ticketTypeIds).toBe(v.promoTicketTypes);
    const many = Array.from({ length: 51 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    expect(errorsOf({ ...percent, ticketTypeIds: many })?.ticketTypeIds).toBe(v.promoTicketTypes);
  });

  it("used_count, eventId a organizationId ze vstupu se zahodí", () => {
    const r = promoCodeFormSchema.parse({ ...percent, usedCount: "5", eventId: "x", organizationId: "y" });
    expect(Object.keys(r).sort()).toEqual(
      ["code", "maxUses", "ticketTypeIds", "type", "validFrom", "validTo", "value"].sort(),
    );
  });
});
