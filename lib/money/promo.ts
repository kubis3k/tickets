import { BPS_100_PERCENT, applyBps, assertNonNegativeSafeInteger, floorDiv, safeMultiply } from "./bps";

/**
 * Výpočet slevy promo kódu (PHASE_1 R5). Čistá funkce, jen integer haléře.
 * - `percent`: sleva za kus, `applyBps(cena kusu, value)` half-up.
 * - `fixed`: jednou za objednávku, nejvýš součet způsobilých řádků, rozpočítá se na jednotlivé kusy
 *   poměrem ceny metodou největšího zbytku (shoda zbytků → dřívější kus), takže součet sedí na haléř.
 * Kategorie mimo `ticketTypeIds` mají slevu 0; prázdné `ticketTypeIds` = všechny kategorie.
 */

export type PromoDefinition = {
  type: "percent" | "fixed";
  /** percent: bps (1–10 000); fixed: haléře (> 0) */
  value: number;
  /** prázdné pole = platí pro všechny kategorie */
  ticketTypeIds: readonly string[];
};

export type PromoLineInput = {
  ticketTypeId: string;
  /** cena za kus v haléřích */
  unitPrice: number;
  qty: number;
};

export type PromoLineDiscount = {
  ticketTypeId: string;
  /** sleva každého kusu řádku v haléřích, délka = qty */
  unitDiscount: number[];
  lineDiscount: number;
};

export type PromoDiscount = {
  /** ve stejném pořadí jako vstupní řádky */
  perLine: PromoLineDiscount[];
  total: number;
};

function assertPromo(promo: PromoDefinition): void {
  assertNonNegativeSafeInteger(promo.value, "promo.value");
  if (promo.value === 0) throw new RangeError("promo.value musí být kladné");
  if (promo.type === "percent" && promo.value > BPS_100_PERCENT) {
    throw new RangeError("procentní sleva musí být v rozsahu 1–10 000 bps");
  }
}

function sum(values: readonly number[]): number {
  let acc = 0;
  for (const v of values) {
    acc += v;
    if (!Number.isSafeInteger(acc)) throw new RangeError("součet přesahuje Number.MAX_SAFE_INTEGER");
  }
  return acc;
}

export function computePromoDiscount(
  promo: PromoDefinition,
  lines: readonly PromoLineInput[],
): PromoDiscount {
  assertPromo(promo);
  for (const line of lines) {
    assertNonNegativeSafeInteger(line.unitPrice, "unitPrice");
    assertNonNegativeSafeInteger(line.qty, "qty");
  }
  const scope = new Set(promo.ticketTypeIds);
  const eligible = (line: PromoLineInput): boolean => scope.size === 0 || scope.has(line.ticketTypeId);

  const unitDiscounts: number[][] = lines.map((line) => new Array<number>(line.qty).fill(0));

  if (promo.type === "percent") {
    lines.forEach((line, i) => {
      if (!eligible(line)) return;
      const unit = applyBps(line.unitPrice, promo.value);
      unitDiscounts[i] = new Array<number>(line.qty).fill(unit);
    });
  } else {
    // jednotlivé způsobilé kusy jako (řádek, index kusu, cena)
    const units: { line: number; unit: number; price: number }[] = [];
    lines.forEach((line, i) => {
      if (!eligible(line)) return;
      for (let u = 0; u < line.qty; u += 1) units.push({ line: i, unit: u, price: line.unitPrice });
    });
    const subtotal = sum(units.map((u) => u.price));
    const total = Math.min(promo.value, subtotal);
    if (total > 0) {
      const shares = units.map((u, order) => {
        const { quotient, remainder } = floorDiv(safeMultiply(total, u.price), subtotal);
        return { ...u, order, quotient, remainder };
      });
      let leftover = total - sum(shares.map((s) => s.quotient));
      const byRemainder = [...shares].sort((a, b) => b.remainder - a.remainder || a.order - b.order);
      for (const share of byRemainder) {
        if (leftover === 0) break;
        share.quotient += 1;
        leftover -= 1;
      }
      for (const share of shares) {
        const row = unitDiscounts[share.line];
        if (row) row[share.unit] = share.quotient;
      }
    }
  }

  const perLine = lines.map((line, i) => {
    const unitDiscount = unitDiscounts[i] ?? [];
    return { ticketTypeId: line.ticketTypeId, unitDiscount, lineDiscount: sum(unitDiscount) };
  });
  return { perLine, total: sum(perLine.map((l) => l.lineDiscount)) };
}
