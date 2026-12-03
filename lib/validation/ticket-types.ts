import { z } from "zod";
import { cs } from "@/lib/i18n/cs";
import { LIMITS, intField, optionalText, percentField, requiredText } from "./form";

const v = cs.eventValidation;

/**
 * Kategorie vstupenky. DPH se zadává v procentech (předvyplněno 12 %), ukládá se jako bps.
 * Pořadí (`sort`) a `inventory` řeší `lib/inventory`, ne formulář.
 */
export const ticketTypeFormSchema = z
  .object({
    name: requiredText(120, v.ticketTypeName),
    description: optionalText(2000, v.ticketTypeDescription),
    vatPercent: percentField(0, LIMITS.vatBpsMax, v.vatPercent),
    totalCapacity: intField(LIMITS.capacityMin, LIMITS.capacityMax, v.totalCapacity),
    maxPerOrder: intField(LIMITS.maxPerOrderMin, LIMITS.maxPerOrderMax, v.maxPerOrder),
  })
  .transform(({ vatPercent, ...rest }) => ({ ...rest, vatRateBps: vatPercent }));

export type TicketTypeFormInput = z.output<typeof ticketTypeFormSchema>;
