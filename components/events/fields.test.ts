import { describe, expect, it } from "vitest";
import type { FieldSpec } from "@/components/forms/spec-form";
import type { EventRow } from "@/lib/events/service";
import { eventFormSchema, venueFormSchema } from "@/lib/validation/events";
import { priceWaveFormSchema } from "@/lib/validation/price-waves";
import { promoCodeFormSchema } from "@/lib/validation/promo-codes";
import { ticketTypeFormSchema } from "@/lib/validation/ticket-types";
import {
  EMPTY_EVENT_VALUES,
  eventFormFields,
  eventToFormValues,
  promoFields,
  ticketTypeFields,
  venueFields,
  waveFields,
} from "./fields";

/** Simuluje odeslání formuláře: hodnoty polí v výchozím stavu, checkboxy jen když jsou zaškrtnuté. */
function submit(specs: readonly FieldSpec[]): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const s of specs) {
    if (s.kind === "group") Object.assign(out, submit(s.fields));
    else if (s.kind === "hidden") out[s.name] = s.value;
    else if (s.kind === "checkbox") {
      if (s.checked) out[s.name] = "on";
    } else if (s.kind === "checks") out[s.name] = [...s.selected];
    else if (s.kind === "file") continue;
    else out[s.name] = s.value ?? "";
  }
  return out;
}

const event = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Noční vlna",
  description: "Řádek 1\nŘádek 2",
  venueId: null,
  startsAt: new Date("2027-07-10T19:00:00Z"),
  endsAt: new Date("2027-07-11T01:00:00Z"),
  doorsAt: null,
  totalCapacity: 900,
  requireHolderNames: true,
  requireAge18: false,
  allowTransfers: true,
  transferCutoffHours: 24,
} as unknown as EventRow;

describe("eventFormFields", () => {
  const values = eventToFormValues(event);

  it("předvyplní pražský čas a kapacitu", () => {
    expect(values.startsAt).toBe("2027-07-10T21:00");
    expect(values.endsAt).toBe("2027-07-11T03:00");
    expect(values.totalCapacity).toBe("900");
  });

  it.each(["details", "settings"] as const)(
    "záložka %s odešle celé schéma akce beze ztráty druhé záložky",
    (section) => {
      const parsed = eventFormSchema.safeParse(submit(eventFormFields(section, values, [])));
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      expect(parsed.data).toMatchObject({
        name: "Noční vlna",
        description: "Řádek 1\nŘádek 2",
        totalCapacity: 900,
        requireHolderNames: true,
        requireAge18: false,
        allowTransfers: true,
        transferCutoffHours: 24,
        doorsAt: null,
      });
      expect(parsed.data.startsAt.toISOString()).toBe("2027-07-10T19:00:00.000Z");
    },
  );

  it("formulář nové akce projde po doplnění povinných polí a má inline místo s prefixem venue", () => {
    const specs = eventFormFields("create", { ...EMPTY_EVENT_VALUES, name: "A", startsAt: "2027-07-10T21:00", totalCapacity: "10" }, []);
    expect(eventFormSchema.safeParse(submit(specs)).success).toBe(true);
    const sent = submit(specs);
    expect(Object.keys(sent)).toEqual(expect.arrayContaining(["venueName", "venueAddress", "venueCity", "venueCapacity"]));
  });

  it("pole místa bez prefixu odpovídají venueFormSchema", () => {
    const sent = submit(venueFields({ name: "Klub", address: "Ulice 1", city: "Praha", capacity: "300" }, ""));
    expect(venueFormSchema.safeParse(sent).success).toBe(true);
  });
});

describe("kategorie, vlny a promo kódy", () => {
  it("nová kategorie má DPH 12 % a projde po vyplnění", () => {
    const sent = submit(ticketTypeFields());
    expect(sent.vatPercent).toBe("12");
    const parsed = ticketTypeFormSchema.safeParse({ ...sent, name: "Early", totalCapacity: "100" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.vatRateBps).toBe(1200);
  });

  it("úprava vlny zachová cenu v haléřích a čas", () => {
    const wave = {
      id: "w",
      ticketTypeId: "t",
      price: 59_950,
      startsAt: new Date("2027-01-10T11:00:00Z"),
      endsAt: null,
      capacity: 40,
      soldCount: 0,
      reservedCount: 0,
      sort: 0,
      createdAt: new Date(),
    };
    const sent = submit(waveFields(wave));
    expect(sent.priceCzk).toBe("599,50");
    const parsed = priceWaveFormSchema.safeParse(sent);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toMatchObject({ price: 59_950, capacity: 40, endsAt: null });
  });

  it("úprava promo kódu zachová typ, hodnotu a kategorie", () => {
    const typeId = "22222222-2222-4222-8222-222222222222";
    const promo = {
      id: "p",
      eventId: "e",
      organizationId: "o",
      code: "JARO",
      type: "percent" as const,
      value: 1250,
      maxUses: null,
      usedCount: 0,
      validFrom: null,
      validTo: null,
      ticketTypeIds: [typeId],
      createdAt: new Date(),
    };
    const sent = submit(promoFields([{ id: typeId, name: "Early" }], promo));
    expect(sent.value).toBe("12,5");
    const parsed = promoCodeFormSchema.safeParse(sent);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toMatchObject({ code: "JARO", type: "percent", value: 1250, ticketTypeIds: [typeId] });
  });
});
