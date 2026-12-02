/** Jak dlouho po odeslání magic linku nejde poslat další (v sekundách). */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Zbývající celé sekundy do `readyAtMs` (nahoru zaokrouhleno, nikdy záporné). */
export function remainingSeconds(readyAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((readyAtMs - nowMs) / 1000));
}
