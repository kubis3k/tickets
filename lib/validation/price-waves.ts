import { z } from "zod";
import { cs } from "@/lib/i18n/cs";
import { LIMITS, czkField, intField, nullable, pragueDateField } from "./form";

const v = cs.eventValidation;

/**
 * Cenová vlna: cena 15–100 000 Kč (minimum Stripe pro CZK), `starts_at < ends_at`, kapacita
 * volitelná (prázdná = vlna bez vlastního limitu). Vztah ke kapacitě kategorie a omezení po
 * prodeji hlídá `lib/pricing/waves.ts` (potřebuje DB).
 */
export const priceWaveFormSchema = z
  .object({
    priceCzk: czkField(LIMITS.wavePriceMin, LIMITS.wavePriceMax, v.wavePrice),
    startsAt: pragueDateField(v.waveStartsAt),
    endsAt: nullable(pragueDateField(v.dateTime)),
    capacity: nullable(intField(LIMITS.capacityMin, LIMITS.capacityMax, v.waveCapacity)),
  })
  .superRefine((data, ctx) => {
    if (data.endsAt && data.endsAt.getTime() <= data.startsAt.getTime()) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: v.waveEndBeforeStart });
    }
  })
  .transform(({ priceCzk, ...rest }) => ({ ...rest, price: priceCzk }));

export type PriceWaveFormInput = z.output<typeof priceWaveFormSchema>;

/** Nové pořadí vln jedné kategorie: každé id nejvýš jednou. */
export const reorderWavesSchema = z.object({
  ticketTypeId: z.uuid({ error: v.waveOrder }),
  waveIds: z
    .array(z.uuid({ error: v.waveOrder }), { error: v.waveOrder })
    .min(1, { error: v.waveOrder })
    .max(50, { error: v.waveOrder })
    .refine((ids) => new Set(ids).size === ids.length, { error: v.waveOrder }),
});

export type ReorderWavesInput = z.output<typeof reorderWavesSchema>;
