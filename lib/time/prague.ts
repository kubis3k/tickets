/**
 * Čas v pražském pásmu pro formuláře (`<input type="datetime-local">`, hodnota "YYYY-MM-DDTHH:mm").
 * Do DB jde vždy UTC instant (`timestamptz`); tady se převádí jen z/do zdi hodin Europe/Prague.
 *
 * Pravidla letního času:
 * - jaro (hodiny skočí 02:00 → 03:00): neexistující čas (02:00–02:59) je neplatný → `null`
 * - podzim (03:00 → 02:00): dvojznačný čas (02:00–02:59) se vykládá jako PRVNÍ výskyt (letní čas)
 */

export const PRAGUE_TZ = "Europe/Prague";

const LOCAL_FORMAT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const HOUR_MS = 3_600_000;

const partsFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: PRAGUE_TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Zeď hodin v Praze pro daný instant, jako "YYYY-MM-DDTHH:mm". */
export function formatPragueLocal(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new RangeError("formatPragueLocal: neplatné datum");
  const p: Record<string, string> = {};
  for (const part of partsFormat.formatToParts(date)) p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * "2026-10-25T14:30" (pražský čas) → instant. Neplatný tvar, neexistující datum (30. 2.)
 * nebo neexistující hodina při přechodu na letní čas → `null`.
 */
export function parsePragueLocal(input: string): Date | null {
  const m = LOCAL_FORMAT.exec(input.trim());
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (year < MIN_YEAR || year > MAX_YEAR) return null;

  // zeď hodin čtená jako UTC; Praha je UTC+1 (zima) nebo UTC+2 (léto)
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const normalized = input.trim();
  const candidates = [wall - 2 * HOUR_MS, wall - HOUR_MS]; // letní offset první = dřívější instant
  for (const utc of candidates) {
    const date = new Date(utc);
    if (formatPragueLocal(date) === normalized) return date;
  }
  return null;
}
