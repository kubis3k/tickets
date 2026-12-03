import { describe, expect, it } from "vitest";
import { applyBps, floorDiv, safeMultiply } from "./bps";

describe("applyBps", () => {
  it.each([
    [0, 1200, 0],
    [1, 0, 0],
    [1, 10_000, 1],
    [1, 4_999, 0], // 0,4999 → 0
    [1, 5_000, 1], // 0,5 → 1 (half-up)
    [10_000, 1, 1],
    [9_999, 1, 1], // 0,9999 → 1
    [4_999, 1, 0], // 0,4999 → 0
    [5_000, 1, 1], // 0,5 → 1
    [12_345, 1_000, 1_235], // 1234,5 → 1235
    [12_344, 1_000, 1_234], // 1234,4 → 1234
    [100_000, 1_250, 12_500],
    [59_900, 10_000, 59_900],
    [99, 3_333, 33], // 32,9967 → 33
  ])("applyBps(%i, %i) = %i", (amount, bps, expected) => {
    expect(applyBps(amount, bps)).toBe(expected);
  });

  it("100 % vrátí celou částku, 0 % nulu", () => {
    for (const amount of [0, 1, 7, 1_500, 10_000_000]) {
      expect(applyBps(amount, 10_000)).toBe(amount);
      expect(applyBps(amount, 0)).toBe(0);
    }
  });

  it("odmítne float, zápor, bps > 10 000 a NaN", () => {
    expect(() => applyBps(1.5, 100)).toThrow(RangeError);
    expect(() => applyBps(-1, 100)).toThrow(RangeError);
    expect(() => applyBps(100, 10_001)).toThrow(RangeError);
    expect(() => applyBps(100, 12.5)).toThrow(RangeError);
    expect(() => applyBps(Number.NaN, 100)).toThrow(RangeError);
  });

  it("odmítne mezivýsledek mimo Number.MAX_SAFE_INTEGER", () => {
    expect(() => applyBps(Number.MAX_SAFE_INTEGER, 2)).toThrow(/MAX_SAFE_INTEGER/);
    // největší amount, kde amount × 10 000 + 5 000 je ještě bezpečné
    const max = Math.floor((Number.MAX_SAFE_INTEGER - 5_000) / 10_000);
    expect(applyBps(max, 10_000)).toBe(max);
  });

  it("je přesná i blízko horní meze (žádná chyba dělení v plovoucí čárce)", () => {
    const amount = 900_719_925_474; // amount × 10 000 ≈ 2^53
    expect(applyBps(amount, 9_999)).toBe(900_629_853_481);
    expect(applyBps(amount, 1)).toBe(90_071_993);
  });
});

describe("floorDiv a safeMultiply", () => {
  it("floorDiv vrací přesný podíl a zbytek", () => {
    expect(floorDiv(0, 7)).toEqual({ quotient: 0, remainder: 0 });
    expect(floorDiv(20, 7)).toEqual({ quotient: 2, remainder: 6 });
    expect(floorDiv(Number.MAX_SAFE_INTEGER, 10_000)).toEqual({
      quotient: 900_719_925_474,
      remainder: 991,
    });
    expect(() => floorDiv(1, 0)).toThrow(RangeError);
    expect(() => floorDiv(-1, 3)).toThrow(RangeError);
  });

  it("safeMultiply hlídá přetečení", () => {
    expect(safeMultiply(1_000, 1_000)).toBe(1_000_000);
    expect(() => safeMultiply(2 ** 30, 2 ** 30)).toThrow(RangeError);
  });
});
