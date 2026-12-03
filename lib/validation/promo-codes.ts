import { z } from "zod";
import { cs } from "@/lib/i18n/cs";
import { parseCzkToHalere, parsePercentToBps } from "@/lib/money/parse";
import { LIMITS, intField, nullable, pragueDateField, uuidListField } from "./form";

const v = cs.eventValidation;

/** Formát kódu po normalizaci (R5). */
export const PROMO_CODE_PATTERN = /^[A-Z0-9_-]{3,32}$/;

/** Kód se ukládá velkými písmeny; unikát v akci je `(event_id, upper(code))`. */
export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase();
}

/**
 * Promo kód. `value` je text: u `percent` procenta (0,01–100 %) → bps, u `fixed` částka v Kč
 * (0,01–100 000 Kč) → haléře. `ticketTypeIds` prázdné = všechny kategorie; že kategorie patří ke
 * stejné akci, ověřuje `lib/promo` v transakci.
 */
export const promoCodeFormSchema = z
  .object({
    code: z
      .string({ error: v.promoCode })
      .transform(normalizePromoCode)
      .pipe(z.string().regex(PROMO_CODE_PATTERN, { error: v.promoCode })),
    type: z.enum(["percent", "fixed"], { error: v.promoType }),
    value: z.string({ error: v.promoPercent }),
    maxUses: nullable(intField(1, LIMITS.promoMaxUsesMax, v.promoMaxUses)),
    validFrom: nullable(pragueDateField(v.dateTime)),
    validTo: nullable(pragueDateField(v.dateTime)),
    ticketTypeIds: uuidListField(LIMITS.ticketTypeIdsMax, v.promoTicketTypes),
  })
  .transform((data, ctx) => {
    const parsed = data.type === "percent" ? parsePercentToBps(data.value) : parseCzkToHalere(data.value);
    const max = data.type === "percent" ? LIMITS.promoPercentMaxBps : LIMITS.fixedDiscountMax;
    const message = data.type === "percent" ? v.promoPercent : v.promoFixed;
    if (parsed === null || parsed < 1 || parsed > max) {
      ctx.addIssue({ code: "custom", path: ["value"], message });
      return z.NEVER;
    }
    if (data.validFrom && data.validTo && data.validTo.getTime() <= data.validFrom.getTime()) {
      ctx.addIssue({ code: "custom", path: ["validTo"], message: v.promoValidTo });
      return z.NEVER;
    }
    return { ...data, value: parsed };
  });

export type PromoCodeFormInput = z.output<typeof promoCodeFormSchema>;
