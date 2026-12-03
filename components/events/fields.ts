import type { FieldSpec } from "@/components/forms/spec-form";
import type { EventRow } from "@/lib/events/service";
import type { Venue } from "@/lib/events/venues";
import { cs } from "@/lib/i18n/cs";
import type { TicketTypeWithInventory } from "@/lib/inventory/capacity";
import { formatBpsInput, formatHalereInput } from "@/lib/money/format";
import type { PriceWaveRow } from "@/lib/pricing/waves";
import type { PromoCodeRow } from "@/lib/promo/service";
import { formatPragueLocal } from "@/lib/time/prague";

/**
 * Sestavení polí formulářů akce (specifikace pro `SpecForm`). Názvy polí odpovídají Zod schématům
 * v `lib/validation/*`; hodnoty se předvyplňují z DB ve tvaru, který schémata umí zpět přečíst
 * (peníze přes `lib/money/format`, čas přes `lib/time/prague`).
 */

const f = cs.eventUi.fields;
const t = cs.eventUi.tickets;

export type EventFormValues = {
  name: string;
  description: string;
  venueId: string;
  startsAt: string;
  endsAt: string;
  doorsAt: string;
  totalCapacity: string;
  requireHolderNames: boolean;
  requireAge18: boolean;
  allowTransfers: boolean;
  transferCutoffHours: string;
};

export const EMPTY_EVENT_VALUES: EventFormValues = {
  name: "",
  description: "",
  venueId: "",
  startsAt: "",
  endsAt: "",
  doorsAt: "",
  totalCapacity: "",
  requireHolderNames: false,
  requireAge18: false,
  allowTransfers: false,
  transferCutoffHours: "0",
};

export function eventToFormValues(event: EventRow): EventFormValues {
  return {
    name: event.name,
    description: event.description ?? "",
    venueId: event.venueId ?? "",
    startsAt: formatPragueLocal(event.startsAt),
    endsAt: event.endsAt ? formatPragueLocal(event.endsAt) : "",
    doorsAt: event.doorsAt ? formatPragueLocal(event.doorsAt) : "",
    totalCapacity: String(event.totalCapacity),
    requireHolderNames: event.requireHolderNames,
    requireAge18: event.requireAge18,
    allowTransfers: event.allowTransfers,
    transferCutoffHours: String(event.transferCutoffHours),
  };
}

export type EventFormSection = "create" | "details" | "settings";

const venueOptions = (venues: readonly Venue[]) => [
  { value: "", label: f.venueNone },
  ...venues.map((v) => ({ value: v.id, label: v.city ? `${v.name}, ${v.city}` : v.name })),
];

function detailFields(v: EventFormValues, venues: readonly Venue[]): FieldSpec[] {
  return [
    { kind: "text", name: "name", label: f.name, value: v.name },
    { kind: "textarea", name: "description", label: f.description, value: v.description, rows: 5 },
    { kind: "datetime", name: "startsAt", label: f.startsAt, value: v.startsAt, hint: f.timeHint },
    { kind: "datetime", name: "doorsAt", label: f.doorsAt, value: v.doorsAt },
    { kind: "datetime", name: "endsAt", label: f.endsAt, value: v.endsAt },
    { kind: "select", name: "venueId", label: f.venue, value: v.venueId, options: venueOptions(venues) },
    {
      kind: "text",
      name: "totalCapacity",
      label: f.totalCapacity,
      value: v.totalCapacity,
      inputMode: "numeric",
      hint: f.totalCapacityHint,
    },
  ];
}

function optionFields(v: EventFormValues): FieldSpec[] {
  return [
    { kind: "checkbox", name: "requireHolderNames", label: f.requireHolderNames, checked: v.requireHolderNames },
    { kind: "checkbox", name: "requireAge18", label: f.requireAge18, checked: v.requireAge18 },
    { kind: "checkbox", name: "allowTransfers", label: f.allowTransfers, checked: v.allowTransfers },
    {
      kind: "text",
      name: "transferCutoffHours",
      label: f.transferCutoffHours,
      value: v.transferCutoffHours,
      inputMode: "numeric",
      hint: f.transferCutoffHint,
    },
  ];
}

/** Skryté nosiče: `updateEventAction` parsuje celé schéma, takže každá záložka odešle i pole té druhé. */
function carryDetails(v: EventFormValues): FieldSpec[] {
  return [
    { kind: "hidden", name: "name", value: v.name },
    { kind: "hidden", name: "description", value: v.description },
    { kind: "hidden", name: "startsAt", value: v.startsAt },
    { kind: "hidden", name: "doorsAt", value: v.doorsAt },
    { kind: "hidden", name: "endsAt", value: v.endsAt },
    { kind: "hidden", name: "venueId", value: v.venueId },
    { kind: "hidden", name: "totalCapacity", value: v.totalCapacity },
  ];
}

function carryOptions(v: EventFormValues): FieldSpec[] {
  const flags = ["requireHolderNames", "requireAge18", "allowTransfers"] as const;
  return [
    ...flags.filter((k) => v[k]).map((k): FieldSpec => ({ kind: "hidden", name: k, value: "on" })),
    { kind: "hidden", name: "transferCutoffHours", value: v.transferCutoffHours },
  ];
}

export function eventFormFields(
  section: EventFormSection,
  values: EventFormValues,
  venues: readonly Venue[],
): FieldSpec[] {
  switch (section) {
    case "create":
      return [
        ...detailFields(values, venues),
        {
          kind: "group",
          legend: f.venueNew,
          hint: f.venueNewHint,
          collapsible: true,
          fields: venueFields({ name: "", address: "", city: "", capacity: "" }, "venue"),
        },
      ];
    case "details":
      return [...detailFields(values, venues), ...carryOptions(values)];
    case "settings":
      return [
        {
          kind: "group",
          legend: cs.eventUi.settings.sectionOptions,
          fields: optionFields(values),
        },
        ...carryDetails(values),
      ];
  }
}

export type VenueFormValues = { name: string; address: string; city: string; capacity: string };

/** `prefix` "venue" → `venueName` (inline místo v akci), bez prefixu → `name` (samostatný formulář místa). */
export function venueFields(v: VenueFormValues, prefix: "venue" | ""): FieldSpec[] {
  const n = (key: keyof VenueFormValues) => (prefix === "" ? key : `${prefix}${key.charAt(0).toUpperCase()}${key.slice(1)}`);
  return [
    { kind: "text", name: n("name"), label: f.venueName, value: v.name },
    { kind: "text", name: n("address"), label: f.venueAddress, value: v.address },
    { kind: "text", name: n("city"), label: f.venueCity, value: v.city },
    { kind: "text", name: n("capacity"), label: f.venueCapacity, value: v.capacity, inputMode: "numeric" },
  ];
}

export function coverFields(): FieldSpec[] {
  return [
    {
      kind: "file",
      name: "cover",
      label: cs.eventUi.cover.file,
      accept: "image/jpeg,image/png,image/webp",
      hint: cs.eventUi.cover.hint,
    },
  ];
}

export function feeOverrideFields(feeOverrideBps: number | null): FieldSpec[] {
  return [
    {
      kind: "text",
      name: "feeOverridePercent",
      label: cs.eventUi.settings.feeLabel,
      value: feeOverrideBps === null ? "" : formatBpsInput(feeOverrideBps),
      inputMode: "decimal",
      hint: cs.eventUi.settings.feeIntro,
    },
  ];
}

/** Výchozí sazba DPH nové kategorie je 12 % (SPEC), maximum na objednávku 10 ks. */
export function ticketTypeFields(type?: TicketTypeWithInventory): FieldSpec[] {
  return [
    { kind: "text", name: "name", label: t.typeName, value: type?.name ?? "" },
    { kind: "textarea", name: "description", label: t.typeDescription, value: type?.description ?? "", rows: 3 },
    {
      kind: "text",
      name: "vatPercent",
      label: t.typeVat,
      value: type ? formatBpsInput(type.vatRateBps) : "12",
      inputMode: "decimal",
    },
    {
      kind: "text",
      name: "totalCapacity",
      label: t.typeCapacity,
      value: type ? String(type.totalCapacity) : "",
      inputMode: "numeric",
    },
    {
      kind: "text",
      name: "maxPerOrder",
      label: t.typeMaxPerOrder,
      value: type ? String(type.maxPerOrder) : "10",
      inputMode: "numeric",
    },
  ];
}

export function waveFields(wave?: PriceWaveRow): FieldSpec[] {
  return [
    {
      kind: "text",
      name: "priceCzk",
      label: t.wavePrice,
      value: wave ? formatHalereInput(wave.price) : "",
      inputMode: "decimal",
    },
    { kind: "datetime", name: "startsAt", label: t.waveStartsAt, value: wave ? formatPragueLocal(wave.startsAt) : "", hint: f.timeHint },
    {
      kind: "datetime",
      name: "endsAt",
      label: t.waveEndsAt,
      value: wave?.endsAt ? formatPragueLocal(wave.endsAt) : "",
      hint: t.waveEndsAtHint,
    },
    {
      kind: "text",
      name: "capacity",
      label: t.waveCapacity,
      value: wave?.capacity != null ? String(wave.capacity) : "",
      inputMode: "numeric",
      hint: t.waveCapacityHint,
    },
  ];
}

export function promoFields(
  types: ReadonlyArray<{ id: string; name: string }>,
  promo?: PromoCodeRow,
): FieldSpec[] {
  const value = promo ? (promo.type === "percent" ? formatBpsInput(promo.value) : formatHalereInput(promo.value)) : "";
  const fields: FieldSpec[] = [
    { kind: "text", name: "code", label: t.promoCode, value: promo?.code ?? "", hint: t.promoCodeHint, autoComplete: "off" },
    {
      kind: "select",
      name: "type",
      label: t.promoType,
      value: promo?.type ?? "percent",
      options: [
        { value: "percent", label: t.promoTypePercent },
        { value: "fixed", label: t.promoTypeFixed },
      ],
    },
    { kind: "text", name: "value", label: t.promoValue, value, inputMode: "decimal" },
    {
      kind: "text",
      name: "maxUses",
      label: t.promoMaxUses,
      value: promo?.maxUses != null ? String(promo.maxUses) : "",
      inputMode: "numeric",
      hint: t.promoMaxUsesHint,
    },
    { kind: "datetime", name: "validFrom", label: t.promoValidFrom, value: promo?.validFrom ? formatPragueLocal(promo.validFrom) : "" },
    { kind: "datetime", name: "validTo", label: t.promoValidTo, value: promo?.validTo ? formatPragueLocal(promo.validTo) : "" },
  ];
  if (types.length > 0) {
    fields.push({
      kind: "checks",
      name: "ticketTypeIds",
      label: t.promoTypes,
      hint: t.promoTypesHint,
      selected: promo?.ticketTypeIds ?? [],
      options: types.map((x) => ({ value: x.id, label: x.name })),
    });
  }
  return fields;
}

export function publishFields(): FieldSpec[] {
  return [
    { kind: "checkbox", name: "confirmVat", label: cs.eventAdmin.publish.confirmVat, checked: false },
    { kind: "checkbox", name: "confirmBilling", label: cs.eventAdmin.publish.confirmBilling, checked: false },
  ];
}
