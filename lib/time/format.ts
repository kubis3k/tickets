import { PRAGUE_TZ } from "./prague";

/** Zobrazení času pro admin (jen výpis, vstup do formulářů řeší `prague.ts`). */

const dateFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

const timeFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `so 12. 12. 2026` v pražském čase. */
export function formatPragueDate(date: Date): string {
  return dateFormat.format(date);
}

/** `so 12. 12. 2026 · 21:00` v pražském čase. */
export function formatPragueDateTime(date: Date): string {
  return `${dateFormat.format(date)} · ${timeFormat.format(date)}`;
}
