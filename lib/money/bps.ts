/**
 * Procenta v bps (1 % = 100 bps) a jediné místo zaokrouhlení podílů z částek.
 * Jen integer aritmetika; každý mezivýsledek musí být `Number.isSafeInteger`.
 */

export const BPS_100_PERCENT = 10_000;

/** Vyhodí RangeError, pokud hodnota není nezáporné bezpečné celé číslo. Hlášení bez hodnoty. */
export function assertNonNegativeSafeInteger(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} musí být nezáporné bezpečné celé číslo`);
  }
}

/** Součin dvou integerů s kontrolou přetečení `Number.MAX_SAFE_INTEGER`. */
export function safeMultiply(a: number, b: number): number {
  const product = a * b;
  if (!Number.isSafeInteger(product)) {
    throw new RangeError("mezivýsledek přesahuje Number.MAX_SAFE_INTEGER");
  }
  return product;
}

/**
 * Celočíselné dělení dolů pro nezáporné `n` a kladné `d`. Výsledek `n / d` v plovoucí čárce se jen
 * odhadne a pak opraví zbytkem, takže je přesný v celém rozsahu bezpečných integerů.
 */
export function floorDiv(n: number, d: number): { quotient: number; remainder: number } {
  assertNonNegativeSafeInteger(n, "dělenec");
  if (!Number.isSafeInteger(d) || d <= 0) throw new RangeError("dělitel musí být kladné bezpečné celé číslo");
  let quotient = Math.trunc(n / d);
  let remainder = n - quotient * d;
  while (remainder < 0) {
    quotient -= 1;
    remainder += d;
  }
  while (remainder >= d) {
    quotient += 1;
    remainder -= d;
  }
  return { quotient, remainder };
}

/**
 * `amount × bps / 10 000` zaokrouhlené half-up na celé haléře.
 * `amount` ≥ 0 v haléřích, `bps` 0–10 000 (0–100 %). Výsledek je vždy 0 ≤ x ≤ amount.
 */
export function applyBps(amount: number, bps: number): number {
  assertNonNegativeSafeInteger(amount, "amount");
  assertNonNegativeSafeInteger(bps, "bps");
  if (bps > BPS_100_PERCENT) throw new RangeError("bps musí být v rozsahu 0–10 000");
  const product = safeMultiply(amount, bps);
  const shifted = product + BPS_100_PERCENT / 2;
  if (!Number.isSafeInteger(shifted)) {
    throw new RangeError("mezivýsledek přesahuje Number.MAX_SAFE_INTEGER");
  }
  return floorDiv(shifted, BPS_100_PERCENT).quotient;
}
