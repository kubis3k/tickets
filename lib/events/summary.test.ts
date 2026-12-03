import { describe, expect, it } from "vitest";
import { ticketSummary, ticketTypeMaxRevenue, type SummaryWave } from "./summary";

const wave = (over: Partial<SummaryWave> & Pick<SummaryWave, "id" | "price">): SummaryWave => ({
  ticketTypeId: "t1",
  capacity: null,
  sort: 0,
  startsAt: new Date("2027-01-01T00:00:00Z"),
  ...over,
});

describe("ticketTypeMaxRevenue", () => {
  it("bez vln je tržba 0", () => {
    expect(ticketTypeMaxRevenue(100, [])).toBe(0);
  });

  it("jedna vlna bez limitu vezme celou kapacitu kategorie", () => {
    expect(ticketTypeMaxRevenue(100, [wave({ id: "a", price: 59_900 })])).toBe(5_990_000);
  });

  it("vlna s limitem + následná vlna bez limitu (v pořadí sort)", () => {
    const waves = [
      wave({ id: "b", price: 69_900, sort: 1 }),
      wave({ id: "a", price: 49_900, sort: 0, capacity: 30 }),
    ];
    // 30 × 499 + 70 × 699
    expect(ticketTypeMaxRevenue(100, waves)).toBe(30 * 49_900 + 70 * 69_900);
  });

  it("limit vlny větší než zbytek kapacity se ořízne, další vlny nedostanou nic", () => {
    const waves = [
      wave({ id: "a", price: 10_000, sort: 0, capacity: 500 }),
      wave({ id: "b", price: 99_900, sort: 1 }),
    ];
    expect(ticketTypeMaxRevenue(100, waves)).toBe(100 * 10_000);
  });

  it("shodné sort řadí podle začátku vlny", () => {
    const waves = [
      wave({ id: "late", price: 20_000, startsAt: new Date("2027-02-01T00:00:00Z"), capacity: 10 }),
      wave({ id: "early", price: 10_000, startsAt: new Date("2027-01-01T00:00:00Z"), capacity: 10 }),
    ];
    expect(ticketTypeMaxRevenue(15, waves)).toBe(10 * 10_000 + 5 * 20_000);
  });

  it("přetečení bezpečného integeru vyhodí chybu", () => {
    expect(() => ticketTypeMaxRevenue(1_000_000, [wave({ id: "a", price: 10 ** 12 })])).toThrow(RangeError);
  });
});

describe("ticketSummary", () => {
  it("sčítá kapacity a tržbu přes kategorie, nepřiřazená kapacita může být záporná", () => {
    const types = [
      { id: "t1", totalCapacity: 100 },
      { id: "t2", totalCapacity: 50 },
    ];
    const waves = [wave({ id: "a", price: 50_000 }), wave({ id: "b", price: 100_000, ticketTypeId: "t2" })];
    expect(ticketSummary(200, types, waves)).toEqual({
      eventCapacity: 200,
      categoriesCapacity: 150,
      unallocated: 50,
      maxRevenue: 100 * 50_000 + 50 * 100_000,
    });
    expect(ticketSummary(120, types, waves).unallocated).toBe(-30);
  });

  it("akce bez kategorií", () => {
    expect(ticketSummary(300, [], [])).toEqual({
      eventCapacity: 300,
      categoriesCapacity: 0,
      unallocated: 300,
      maxRevenue: 0,
    });
  });
});
