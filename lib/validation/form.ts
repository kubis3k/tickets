import { z } from "zod";
import { cs } from "@/lib/i18n/cs";
import { parseCzkToHalere, parsePercentToBps } from "@/lib/money/parse";
import { parsePragueLocal } from "@/lib/time/prague";

/**
 * Stavební kameny pro formulářové schémata (vstup = text z formuláře, výstup = integer haléře / bps,
 * `Date`, boolean). Peníze a procenta se parsují jen přes `lib/money/parse` (bez float).
 */

const v = cs.eventValidation;

/** Limity ze zadání fáze 1 (krok 6). Částky v haléřích, procenta v bps. */
export const LIMITS = {
  capacityMin: 1,
  capacityMax: 1_000_000,
  /** minimum Stripe pro CZK: 15 Kč */
  wavePriceMin: 1_500,
  wavePriceMax: 10_000_000,
  maxPerOrderMin: 1,
  maxPerOrderMax: 50,
  vatBpsMax: 10_000,
  transferCutoffHoursMax: 168,
  /** fixní sleva: nejvýš 100 000 Kč */
  fixedDiscountMax: 10_000_000,
  promoPercentMaxBps: 10_000,
  promoMaxUsesMax: 1_000_000,
  ticketTypeIdsMax: 50,
} as const;

/** Prázdný řetězec / chybějící hodnota → `null`, jinak oříznutý string; potom se validuje `inner`. */
export function nullable<T extends z.ZodType>(inner: T) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }, inner.nullable());
}

/** Povinný text 1–`max` znaků po oříznutí. */
export const requiredText = (max: number, message: string) =>
  z.string({ error: message }).trim().min(1, { error: message }).max(max, { error: message });

/** Nepovinný text (prázdný = `null`) nejvýš `max` znaků. */
export const optionalText = (max: number, message: string) =>
  nullable(z.string({ error: message }).max(max, { error: message }));

/** Celé číslo z textu (jen číslice, max. 9 míst) v rozsahu `min`–`max`. */
export const intField = (min: number, max: number, message: string) =>
  z
    .string({ error: message })
    .trim()
    .transform((text) => (/^\d{1,9}$/.test(text) ? Number(text) : Number.NaN))
    .pipe(z.number({ error: message }).int({ error: message }).min(min, { error: message }).max(max, { error: message }));

/** Částka v Kč z textu → haléře v rozsahu `min`–`max` (haléře). */
export const czkField = (min: number, max: number, message: string) =>
  z
    .string({ error: message })
    .trim()
    .transform((text) => parseCzkToHalere(text) ?? Number.NaN)
    .pipe(z.number({ error: message }).int({ error: message }).min(min, { error: message }).max(max, { error: message }));

/** Procenta z textu → bps v rozsahu `min`–`max` (bps). */
export const percentField = (min: number, max: number, message: string) =>
  z
    .string({ error: message })
    .trim()
    .transform((text) => parsePercentToBps(text) ?? Number.NaN)
    .pipe(z.number({ error: message }).int({ error: message }).min(min, { error: message }).max(max, { error: message }));

/** "YYYY-MM-DDTHH:mm" v pražském čase → `Date`. Neexistující čas má vlastní hlášku. */
export const pragueDateField = (message: string) =>
  z
    .string({ error: message })
    .trim()
    .transform((text, ctx) => {
      const date = parsePragueLocal(text);
      if (date) return date;
      const wellFormed = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text);
      ctx.addIssue({ code: "custom", message: wellFormed ? v.dateTimeGap : message });
      return z.NEVER;
    });

/** Checkbox z formuláře: `on` / `true` = zapnuto, cokoli jiné (i chybějící pole) = vypnuto. */
export const checkboxField = z.preprocess(
  (value) => value === "on" || value === "true" || value === true,
  z.boolean(),
);

/** Pole UUID z `FormData.getAll` (nebo jednoho řetězce); prázdné = `[]`, bez duplicit, nejvýš `max`. */
export const uuidListField = (max: number, message: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === "") return [];
      return Array.isArray(value) ? value : [value];
    },
    z
      .array(z.uuid({ error: message }), { error: message })
      .max(max, { error: message })
      .refine((ids) => new Set(ids).size === ids.length, { error: message }),
  );

/** Zod issues → `{ pole formuláře: první hláška }`. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key !== "" && !(key in out)) out[key] = issue.message;
  }
  return out;
}
