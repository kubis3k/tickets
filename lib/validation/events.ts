import { z } from "zod";
import { cs } from "@/lib/i18n/cs";
import {
  LIMITS,
  checkboxField,
  intField,
  nullable,
  optionalText,
  percentField,
  pragueDateField,
  requiredText,
} from "./form";

const v = cs.eventValidation;

/**
 * Údaje akce (formulář: text → hodnoty pro DB). Pravidlo času: `doors_at ≤ starts_at < ends_at`.
 * `ends_at` může u konceptu chybět (vyžaduje ho až zveřejnění). Slug, stav a poplatek se tu
 * záměrně nenastavují (slug generuje server, poplatek viz `eventFeeOverrideSchema`).
 */
export const eventFormSchema = z
  .object({
    name: requiredText(120, v.eventName),
    description: optionalText(5000, v.description),
    venueId: nullable(z.uuid({ error: v.venueId })),
    startsAt: pragueDateField(v.startsAt),
    endsAt: nullable(pragueDateField(v.dateTime)),
    doorsAt: nullable(pragueDateField(v.dateTime)),
    totalCapacity: intField(LIMITS.capacityMin, LIMITS.capacityMax, v.totalCapacity),
    requireHolderNames: checkboxField,
    requireAge18: checkboxField,
    allowTransfers: checkboxField,
    /** prázdné pole = 0 (bez uzávěrky) */
    transferCutoffHours: z.preprocess(
      (value) => (value === undefined || (typeof value === "string" && value.trim() === "") ? "0" : value),
      intField(0, LIMITS.transferCutoffHoursMax, v.transferCutoffHours),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.doorsAt && data.doorsAt.getTime() > data.startsAt.getTime()) {
      ctx.addIssue({ code: "custom", path: ["doorsAt"], message: v.doorsAfterStart });
    }
    if (data.endsAt && data.endsAt.getTime() <= data.startsAt.getTime()) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: v.endBeforeStart });
    }
  });

export type EventFormInput = z.output<typeof eventFormSchema>;

/** Přepis poplatku akce (jen platform admin). Prázdné pole = poplatek organizace (`null`). */
export const eventFeeOverrideSchema = z
  .object({
    feeOverridePercent: nullable(percentField(0, 10_000, v.feeOverride)),
  })
  .transform((data) => ({ feeOverrideBps: data.feeOverridePercent }));

export type EventFeeOverrideInput = z.output<typeof eventFeeOverrideSchema>;

/** Místo konání (výběr existujícího se řeší přes `venueId`, nové se zadává inline). */
export const venueFormSchema = z.object({
  name: requiredText(120, v.venueName),
  address: optionalText(200, v.venueText),
  city: optionalText(120, v.venueText),
  capacity: nullable(intField(0, LIMITS.capacityMax, v.venueCapacity)),
});

export type VenueFormInput = z.output<typeof venueFormSchema>;
