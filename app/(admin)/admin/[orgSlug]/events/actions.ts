"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOrgRoleBySlug, requirePlatformAdmin } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { createDraftEvent, deleteDraftEvent, setEventFeeOverride, updateEvent } from "@/lib/events/service";
import { upsertVenue } from "@/lib/events/venues";
import { cs } from "@/lib/i18n/cs";
import { stringEntries, type MutationResult, type OrgFormState } from "@/lib/orgs/state";
import { eventFeeOverrideSchema, eventFormSchema, venueFormSchema } from "@/lib/validation/events";
import { fieldErrors } from "@/lib/validation/form";

/**
 * Server actions akcí (PHASE_1 krok 7). Řádek 1 guard, řádek 2 Zod; `organization_id` vždy
 * z guardu (slug z URL), nikdy z formuláře. Pole `feeOverride*` běžné akce ignorují.
 */

const e = cs.eventAdmin.errors;
const EDIT_ROLES = ["owner", "staff"] as const;
const idSchema = z.uuid();
const optionalIdSchema = z.uuid().nullable();

/** Pole nového místa v formuláři akce mají prefix `venue` (`venueName`, `venueCity`, …). */
function inlineVenueValues(values: Record<string, string>): Record<string, string> | null {
  if ((values.venueName ?? "").trim() === "") return null;
  return {
    name: values.venueName ?? "",
    address: values.venueAddress ?? "",
    city: values.venueCity ?? "",
    capacity: values.venueCapacity ?? "",
  };
}

const eventsPath = (slug: string) => `/admin/${slug}/events`;

export async function createEventAction(
  slug: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const values = stringEntries(formData);
  const parsed = eventFormSchema.safeParse(values);
  const venueValues = inlineVenueValues(values);
  const venue = venueValues ? venueFormSchema.safeParse(venueValues) : null;
  if (!parsed.success || (venue && !venue.success)) {
    return {
      error: e.invalidInput,
      fieldErrors: { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...venuePrefixed(venue) },
      values,
    };
  }

  const result = await getDb().transaction(async (tx) => {
    let venueId = parsed.data.venueId;
    if (venue?.success) {
      const created = await upsertVenue(tx, { orgId: org.id, actorId: user.id, venueId: null, input: venue.data });
      if (!created.ok) return { ok: false as const, reason: "venue_not_found" as const };
      venueId = created.id;
    }
    return createDraftEvent(tx, { orgId: org.id, actorId: user.id, input: { ...parsed.data, venueId } });
  });
  if (!result.ok) return { error: result.reason === "venue_not_found" ? e.venueNotFound : e.eventNotFound, values };

  revalidatePath(eventsPath(org.slug));
  redirect(`${eventsPath(org.slug)}/${result.id}`);
}

function venuePrefixed(
  venue: ReturnType<typeof venueFormSchema.safeParse> | null,
): Record<string, string> {
  if (!venue || venue.success) return {};
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(fieldErrors(venue.error))) {
    out[`venue${key.charAt(0).toUpperCase()}${key.slice(1)}`] = message;
  }
  return out;
}

export async function updateEventAction(
  slug: string,
  eventId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(eventId);
  const values = stringEntries(formData);
  const parsed = eventFormSchema.safeParse(values);
  if (!id.success) return { error: e.eventNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    updateEvent(tx, { orgId: org.id, eventId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) {
    if (result.reason === "capacity_below_categories") {
      return {
        error: e.capacityBelowCategories(result.sum),
        fieldErrors: { totalCapacity: e.capacityBelowCategories(result.sum) },
        values,
      };
    }
    return { error: result.reason === "venue_not_found" ? e.venueNotFound : e.eventNotFound, values };
  }

  revalidatePath(eventsPath(org.slug), "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}

export async function deleteDraftEventAction(slug: string, eventId: string): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(eventId);
  if (!id.success) return { ok: false, error: e.eventNotFound };

  const result = await getDb().transaction((tx) =>
    deleteDraftEvent(tx, { orgId: org.id, eventId: id.data, actorId: user.id }),
  );
  if (!result.ok) {
    return { ok: false, error: result.reason === "not_found" ? e.eventNotFound : e.eventNotDeletable };
  }
  revalidatePath(eventsPath(org.slug));
  return { ok: true, message: cs.eventAdmin.deleted };
}

/** Nové místo (`venueId` null) nebo úprava existujícího místa organizace. */
export async function upsertVenueAction(
  slug: string,
  venueId: string | null,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = optionalIdSchema.safeParse(venueId);
  const values = stringEntries(formData);
  const parsed = venueFormSchema.safeParse(values);
  if (!id.success) return { error: e.venueNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    upsertVenue(tx, { orgId: org.id, actorId: user.id, venueId: id.data, input: parsed.data }),
  );
  if (!result.ok) return { error: e.venueNotFound, values };
  revalidatePath(eventsPath(org.slug), "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}

/** Přepis provize akce: jen platform admin (ne owner ani staff). */
export async function setEventFeeOverrideAction(
  slug: string,
  eventId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const admin = await requirePlatformAdmin();
  const id = idSchema.safeParse(eventId);
  const values = stringEntries(formData);
  const parsed = eventFeeOverrideSchema.safeParse(values);
  if (!id.success) return { error: e.eventNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    setEventFeeOverride(tx, {
      orgSlug: slug,
      eventId: id.data,
      actorId: admin.id,
      feeOverrideBps: parsed.data.feeOverrideBps,
    }),
  );
  if (!result.ok) return { error: e.eventNotFound, values };
  revalidatePath(eventsPath(slug), "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}
