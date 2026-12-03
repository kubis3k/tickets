import { describe, expect, it } from "vitest";
import { computePromoDiscount, type PromoDefinition, type PromoLineInput } from "./promo";

const A = "tt-a";
const B = "tt-b";
const C = "tt-c";

describe("computePromoDiscount: percent (za kus)", () => {
  it("10 % z 599 Kč = 59,90 Kč za kus", () => {
    const r = computePromoDiscount({ type: "percent", value: 1_000, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 59_900, qty: 3 },
    ]);
    expect(r.perLine).toEqual([{ ticketTypeId: A, unitDiscount: [5_990, 5_990, 5_990], lineDiscount: 17_970 }]);
    expect(r.total).toBe(17_970);
  });

  it("zaokrouhlení half-up za kus, ne za řádek", () => {
    // 15 % z 3,33 Kč = 49,95 hal. → 50 za kus; 3 kusy = 150 (za řádek by vyšlo 149,85 → 150, ale za kus je to pravidlo)
    const r = computePromoDiscount({ type: "percent", value: 1_500, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 333, qty: 3 },
    ]);
    expect(r.perLine[0]?.unitDiscount).toEqual([50, 50, 50]);
    expect(r.total).toBe(150);
  });

  it("1 haléř: 49,99 % → 0, 50 % → 1", () => {
    const line = [{ ticketTypeId: A, unitPrice: 1, qty: 1 }];
    expect(computePromoDiscount({ type: "percent", value: 4_999, ticketTypeIds: [] }, line).total).toBe(0);
    expect(computePromoDiscount({ type: "percent", value: 5_000, ticketTypeIds: [] }, line).total).toBe(1);
  });

  it("100 % = celá cena, kategorie mimo ticketTypeIds 0", () => {
    const r = computePromoDiscount({ type: "percent", value: 10_000, ticketTypeIds: [A] }, [
      { ticketTypeId: A, unitPrice: 50_000, qty: 2 },
      { ticketTypeId: B, unitPrice: 80_000, qty: 1 },
    ]);
    expect(r.perLine).toEqual([
      { ticketTypeId: A, unitDiscount: [50_000, 50_000], lineDiscount: 100_000 },
      { ticketTypeId: B, unitDiscount: [0], lineDiscount: 0 },
    ]);
    expect(r.total).toBe(100_000);
  });

  it("cena 0 a prázdný košík → 0", () => {
    expect(
      computePromoDiscount({ type: "percent", value: 5_000, ticketTypeIds: [] }, [
        { ticketTypeId: A, unitPrice: 0, qty: 2 },
      ]).total,
    ).toBe(0);
    expect(computePromoDiscount({ type: "percent", value: 5_000, ticketTypeIds: [] }, [])).toEqual({
      perLine: [],
      total: 0,
    });
  });
});

describe("computePromoDiscount: fixed (jednou za objednávku)", () => {
  it("100 Kč na 3 stejné kusy: 3334 + 3333 + 3333", () => {
    const r = computePromoDiscount({ type: "fixed", value: 10_000, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 50_000, qty: 3 },
    ]);
    expect(r.perLine[0]?.unitDiscount).toEqual([3_334, 3_333, 3_333]);
    expect(r.total).toBe(10_000);
  });

  it("rozpočet poměrem ceny přes řádky, součet sedí na haléř", () => {
    const r = computePromoDiscount({ type: "fixed", value: 10_000, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 30_000, qty: 1 },
      { ticketTypeId: B, unitPrice: 60_000, qty: 1 },
      { ticketTypeId: C, unitPrice: 10_000, qty: 1 },
    ]);
    expect(r.perLine.map((l) => l.lineDiscount)).toEqual([3_000, 6_000, 1_000]);
    expect(r.total).toBe(10_000);
  });

  it("fixed > způsobilý subtotal → sleva = subtotal, každý kus zdarma", () => {
    const r = computePromoDiscount({ type: "fixed", value: 1_000_000, ticketTypeIds: [A] }, [
      { ticketTypeId: A, unitPrice: 25_000, qty: 2 },
      { ticketTypeId: B, unitPrice: 40_000, qty: 1 },
    ]);
    expect(r.perLine).toEqual([
      { ticketTypeId: A, unitDiscount: [25_000, 25_000], lineDiscount: 50_000 },
      { ticketTypeId: B, unitDiscount: [0], lineDiscount: 0 },
    ]);
    expect(r.total).toBe(50_000);
  });

  it("1 haléř jde na první kus s největším zbytkem (shoda → dřívější kus)", () => {
    const r = computePromoDiscount({ type: "fixed", value: 1, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 100, qty: 1 },
      { ticketTypeId: B, unitPrice: 300, qty: 1 },
    ]);
    expect(r.perLine.map((l) => l.unitDiscount)).toEqual([[0], [1]]);
    const tie = computePromoDiscount({ type: "fixed", value: 1, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 100, qty: 2 },
    ]);
    expect(tie.perLine[0]?.unitDiscount).toEqual([1, 0]);
  });

  it("kusy za 0 Kč slevu nedostanou", () => {
    const r = computePromoDiscount({ type: "fixed", value: 5, ticketTypeIds: [] }, [
      { ticketTypeId: A, unitPrice: 0, qty: 3 },
      { ticketTypeId: B, unitPrice: 7, qty: 2 },
    ]);
    expect(r.perLine[0]?.unitDiscount).toEqual([0, 0, 0]);
    expect(r.perLine[1]?.lineDiscount).toBe(5);
  });

  it("žádný způsobilý řádek → 0", () => {
    const r = computePromoDiscount({ type: "fixed", value: 10_000, ticketTypeIds: [C] }, [
      { ticketTypeId: A, unitPrice: 50_000, qty: 1 },
    ]);
    expect(r.total).toBe(0);
    expect(r.perLine[0]?.unitDiscount).toEqual([0]);
  });
});

describe("computePromoDiscount: neplatný vstup", () => {
  const line = [{ ticketTypeId: A, unitPrice: 100, qty: 1 }];
  it.each<[string, PromoDefinition, PromoLineInput[]]>([
    ["percent > 100 %", { type: "percent", value: 10_001, ticketTypeIds: [] }, line],
    ["value 0", { type: "fixed", value: 0, ticketTypeIds: [] }, line],
    ["value float", { type: "fixed", value: 10.5, ticketTypeIds: [] }, line],
    ["záporná cena", { type: "fixed", value: 10, ticketTypeIds: [] }, [{ ticketTypeId: A, unitPrice: -1, qty: 1 }]],
    ["float cena", { type: "fixed", value: 10, ticketTypeIds: [] }, [{ ticketTypeId: A, unitPrice: 1.5, qty: 1 }]],
    ["float qty", { type: "percent", value: 10, ticketTypeIds: [] }, [{ ticketTypeId: A, unitPrice: 1, qty: 1.5 }]],
  ])("%s → RangeError", (_name, promo, lines) => {
    expect(() => computePromoDiscount(promo, lines)).toThrow(RangeError);
  });
});

/** Deterministický PRNG (mulberry32), aby byl property test opakovatelný bez další závislosti. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

describe("computePromoDiscount: property test (seedovaný)", () => {
  const SEED = 0x1d_2026;
  const RUNS = 3_000;
  const IDS = ["t1", "t2", "t3", "t4", "t5"];

  it(`invarianty platí pro ${RUNS} náhodných vstupů`, () => {
    const rnd = mulberry32(SEED);
    const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
    // ceny včetně hran: 0, 1 haléř, 15 Kč (min. Stripe) až 100 000 Kč
    const price = () => [0, 1, 1_500, 10_000_000][int(0, 3)] ?? 0;

    for (let run = 0; run < RUNS; run += 1) {
      const lines: PromoLineInput[] = Array.from({ length: int(0, 5) }, () => ({
        ticketTypeId: IDS[int(0, IDS.length - 1)] ?? "t1",
        unitPrice: rnd() < 0.2 ? price() : int(0, 10_000_000),
        qty: int(0, 50),
      }));
      const ticketTypeIds = IDS.filter(() => rnd() < 0.3);
      const promo: PromoDefinition =
        rnd() < 0.5
          ? { type: "percent", value: rnd() < 0.1 ? 10_000 : int(1, 10_000), ticketTypeIds }
          : { type: "fixed", value: rnd() < 0.1 ? 1 : int(1, 10_000_000), ticketTypeIds };

      const r = computePromoDiscount(promo, lines);
      const ctx = `run ${run}: ${JSON.stringify({ promo, lines })}`;
      const inScope = (id: string) => ticketTypeIds.length === 0 || ticketTypeIds.includes(id);
      const eligibleSubtotal = lines
        .filter((l) => inScope(l.ticketTypeId))
        .reduce((acc, l) => acc + l.unitPrice * l.qty, 0);

      expect(r.perLine, ctx).toHaveLength(lines.length);
      expect(r.perLine.reduce((acc, l) => acc + l.lineDiscount, 0), ctx).toBe(r.total);
      expect(Number.isSafeInteger(r.total), ctx).toBe(true);
      expect(r.total, ctx).toBeGreaterThanOrEqual(0);
      expect(r.total, ctx).toBeLessThanOrEqual(eligibleSubtotal);
      if (promo.type === "fixed") expect(r.total, ctx).toBe(Math.min(promo.value, eligibleSubtotal));

      r.perLine.forEach((pl, i) => {
        const line = lines[i]!;
        expect(pl.ticketTypeId, ctx).toBe(line.ticketTypeId);
        expect(pl.unitDiscount, ctx).toHaveLength(line.qty);
        expect(pl.unitDiscount.reduce((a, b) => a + b, 0), ctx).toBe(pl.lineDiscount);
        for (const d of pl.unitDiscount) {
          expect(Number.isInteger(d), ctx).toBe(true);
          expect(d, ctx).toBeGreaterThanOrEqual(0);
          expect(d, ctx).toBeLessThanOrEqual(line.unitPrice);
        }
        if (!inScope(line.ticketTypeId)) expect(pl.lineDiscount, ctx).toBe(0);
      });
    }
  });
});
