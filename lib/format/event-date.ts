const TZ = "Europe/Prague";

const parts = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

/** Česky „pá 21. 5. 2027" z data `YYYY-MM-DD` (bez času, Europe/Prague). */
export function formatEventDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new Error("Neplatné datum akce");
  // poledne UTC: v Europe/Prague nikdy nepřeskočí na jiný den
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error("Neplatné datum akce");
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.formatToParts(d).find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")}. ${get("month")}. ${get("year")}`;
}
