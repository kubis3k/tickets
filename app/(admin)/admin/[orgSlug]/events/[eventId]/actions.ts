"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { loadCurrentContracts } from "@/lib/contracts/documents";
import { getDb } from "@/lib/db/client";
import { publishEvent, unpublishEvent } from "@/lib/events/publish";
import { MAX_COVER_BYTES, setEventCover } from "@/lib/storage/event-cover";
import { createSupabaseCoverStorage } from "@/lib/storage/supabase-cover-storage";
import { cs } from "@/lib/i18n/cs";
import {
  createTicketType,
  deleteTicketType,
  updateTicketType,
  type CreateTicketTypeResult,
  type UpdateTicketTypeResult,
} from "@/lib/inventory/capacity";
import { stringEntries, type MutationResult, type OrgFormState } from "@/lib/orgs/state";
import { createWave, deleteWave, reorderWaves, updateWave } from "@/lib/pricing/waves";
import {
  createPromo,
  deletePromo,
  endPromo,
  updatePromo,
  type CreatePromoResult,
  type UpdatePromoResult,
} from "@/lib/promo/service";
import { fieldErrors } from "@/lib/validation/form";
import { priceWaveFormSchema, reorderWavesSchema } from "@/lib/validation/price-waves";
import { promoCodeFormSchema } from "@/lib/validation/promo-codes";
import { ticketTypeFormSchema } from "@/lib/validation/ticket-types";

/**
 * Server actions obsahu akce: kategorie (krok 8), cenové vlny (krok 9), promo kódy (krok 10).
 * Guard owner/staff, Zod, `orgId` z guardu; id z argumentů se vždy ověřují proti organizaci.
 */

const e = cs.eventAdmin.errors;
const EDIT_ROLES = ["owner", "staff"] as const;
const idSchema = z.uuid();

type Failure = Extract<CreateTicketTypeResult | UpdateTicketTypeResult, { ok: false }>;

function failureState(result: Failure, values: Record<string, string>): OrgFormState {
  switch (result.reason) {
    case "not_found":
      return { error: e.ticketTypeNotFound, values };
    case "vat_locked":
      return { error: e.vatLocked, fieldErrors: { vatPercent: e.vatLocked }, values };
    case "exceeds_event_capacity": {
      const message = e.exceedsEventCapacity(result.available);
      return { error: message, fieldErrors: { totalCapacity: message }, values };
    }
    case "capacity_below_used": {
      const message = e.capacityBelowUsed(result.used);
      return { error: message, fieldErrors: { totalCapacity: message }, values };
    }
    case "capacity_below_wave": {
      const message = e.capacityBelowWave(result.wave);
      return { error: message, fieldErrors: { totalCapacity: message }, values };
    }
  }
}

export async function createTicketTypeAction(
  slug: string,
  eventId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(eventId);
  const values = stringEntries(formData);
  const parsed = ticketTypeFormSchema.safeParse(values);
  if (!id.success) return { error: e.eventNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    createTicketType(tx, { orgId: org.id, eventId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) return result.reason === "not_found" ? { error: e.eventNotFound, values } : failureState(result, values);
  revalidatePath(`/admin/${org.slug}/events/${id.data}`, "layout");
  return { ok: true, message: cs.eventAdmin.saved };
}

export async function updateTicketTypeAction(
  slug: string,
  ticketTypeId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(ticketTypeId);
  const values = stringEntries(formData);
  const parsed = ticketTypeFormSchema.safeParse(values);
  if (!id.success) return { error: e.ticketTypeNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    updateTicketType(tx, { orgId: org.id, ticketTypeId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) return failureState(result, values);
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}

export async function deleteTicketTypeAction(slug: string, ticketTypeId: string): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(ticketTypeId);
  if (!id.success) return { ok: false, error: e.ticketTypeNotFound };

  const result = await getDb().transaction((tx) =>
    deleteTicketType(tx, { orgId: org.id, ticketTypeId: id.data, actorId: user.id }),
  );
  if (!result.ok) {
    const error =
      result.reason === "not_found"
        ? e.ticketTypeNotFound
        : result.reason === "promo_exclusive"
          ? e.ticketTypePromoExclusive
          : e.ticketTypeInUse;
    return { ok: false, error };
  }
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.deleted };
}

// --- Cenové vlny (krok 9) ---

export async function createWaveAction(
  slug: string,
  ticketTypeId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(ticketTypeId);
  const values = stringEntries(formData);
  const parsed = priceWaveFormSchema.safeParse(values);
  if (!id.success) return { error: e.ticketTypeNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    createWave(tx, { orgId: org.id, ticketTypeId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) {
    if (result.reason === "not_found") return { error: e.ticketTypeNotFound, values };
    const message = e.waveCapacityExceeds(result.max);
    return { error: message, fieldErrors: { capacity: message }, values };
  }
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.saved };
}

export async function updateWaveAction(
  slug: string,
  waveId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(waveId);
  const values = stringEntries(formData);
  const parsed = priceWaveFormSchema.safeParse(values);
  if (!id.success) return { error: e.waveNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    updateWave(tx, { orgId: org.id, waveId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) {
    switch (result.reason) {
      case "not_found":
        return { error: e.waveNotFound, values };
      case "wave_locked":
        return { error: e.waveLocked, values };
      case "wave_capacity_exceeds": {
        const message = e.waveCapacityExceeds(result.max);
        return { error: message, fieldErrors: { capacity: message }, values };
      }
      case "capacity_below_used": {
        const message = e.waveCapacityBelowUsed(result.used);
        return { error: message, fieldErrors: { capacity: message }, values };
      }
    }
  }
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}

export async function deleteWaveAction(slug: string, waveId: string): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(waveId);
  if (!id.success) return { ok: false, error: e.waveNotFound };

  const result = await getDb().transaction((tx) => deleteWave(tx, { orgId: org.id, waveId: id.data, actorId: user.id }));
  if (!result.ok) return { ok: false, error: result.reason === "not_found" ? e.waveNotFound : e.waveNotDeletable };
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.deleted };
}

export async function reorderWavesAction(
  slug: string,
  input: { ticketTypeId: string; waveIds: string[] },
): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const parsed = reorderWavesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: e.waveOrderInvalid };

  const result = await getDb().transaction((tx) => reorderWaves(tx, { orgId: org.id, actorId: user.id, input: parsed.data }));
  if (!result.ok) return { ok: false, error: result.reason === "not_found" ? e.ticketTypeNotFound : e.waveOrderInvalid };
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}

// --- Promo kódy (krok 10) ---

/** `ticketTypeIds` je víceznačné pole formuláře (checkboxy) → `getAll`. */
function promoValues(formData: FormData): Record<string, unknown> {
  return {
    ...stringEntries(formData),
    ticketTypeIds: formData.getAll("ticketTypeIds").filter((v) => typeof v === "string"),
  };
}

function promoFailure(
  result: Extract<CreatePromoResult | UpdatePromoResult, { ok: false }>,
  values: Record<string, string>,
): OrgFormState {
  switch (result.reason) {
    case "not_found":
      return { error: e.promoNotFound, values };
    case "invalid_ticket_types":
      return { error: e.promoInvalidTicketTypes, fieldErrors: { ticketTypeIds: e.promoInvalidTicketTypes }, values };
    case "duplicate_code": {
      const message = e.promoDuplicate(result.code);
      return { error: message, fieldErrors: { code: message }, values };
    }
    case "max_uses_below_used": {
      const message = e.promoMaxUsesBelowUsed(result.used);
      return { error: message, fieldErrors: { maxUses: message }, values };
    }
  }
}

export async function createPromoAction(
  slug: string,
  eventId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(eventId);
  const parsed = promoCodeFormSchema.safeParse(promoValues(formData));
  const values = stringEntries(formData);
  if (!id.success) return { error: e.eventNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    createPromo(tx, { orgId: org.id, eventId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) {
    return result.reason === "not_found" ? { error: e.eventNotFound, values } : promoFailure(result, values);
  }
  revalidatePath(`/admin/${org.slug}/events/${id.data}`, "layout");
  return { ok: true, message: cs.eventAdmin.saved };
}

export async function updatePromoAction(
  slug: string,
  promoId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(promoId);
  const parsed = promoCodeFormSchema.safeParse(promoValues(formData));
  const values = stringEntries(formData);
  if (!id.success) return { error: e.promoNotFound };
  if (!parsed.success) return { error: e.invalidInput, fieldErrors: fieldErrors(parsed.error), values };

  const result = await getDb().transaction((tx) =>
    updatePromo(tx, { orgId: org.id, promoId: id.data, actorId: user.id, input: parsed.data }),
  );
  if (!result.ok) return promoFailure(result, values);
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.saved : cs.eventAdmin.noChanges };
}

export async function deletePromoAction(slug: string, promoId: string): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(promoId);
  if (!id.success) return { ok: false, error: e.promoNotFound };

  const result = await getDb().transaction((tx) =>
    deletePromo(tx, { orgId: org.id, promoId: id.data, actorId: user.id }),
  );
  if (!result.ok) return { ok: false, error: result.reason === "in_use" ? e.promoInUse : e.promoNotFound };
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.deleted };
}

export async function endPromoAction(slug: string, promoId: string): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(promoId);
  if (!id.success) return { ok: false, error: e.promoNotFound };

  const result = await getDb().transaction((tx) =>
    endPromo(tx, { orgId: org.id, promoId: id.data, actorId: user.id }),
  );
  if (!result.ok) return { ok: false, error: e.promoNotFound };
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: result.changed ? cs.eventAdmin.promoEnded : cs.eventAdmin.noChanges };
}

/** Obě potvrzení (DPH a fakturační údaje) jsou povinná checkboxy (R6, legal §7). */
const publishSchema = z.object({
  eventId: z.uuid(),
  confirmVat: z.literal("on"),
  confirmBilling: z.literal("on"),
});

/**
 * Zveřejnění akce (krok 12). Checklist vyhodnocuje server v transakci (`lib/events/publish.ts`),
 * stav z klienta se nepoužívá.
 */
export async function publishEventAction(
  slug: string,
  eventId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const parsed = publishSchema.safeParse({ ...stringEntries(formData), eventId });
  if (!parsed.success) {
    const badId = parsed.error.issues.some((i) => i.path[0] === "eventId");
    return { error: badId ? e.eventNotFound : e.publishConfirm };
  }

  const result = await getDb().transaction((tx) =>
    publishEvent(tx, {
      orgId: org.id,
      eventId: parsed.data.eventId,
      actorId: user.id,
      contracts: loadCurrentContracts(),
    }),
  );
  if (!result.ok) {
    if (result.reason === "checklist") return { error: e.publishChecklist };
    return { error: result.reason === "not_draft" ? e.notDraft : e.eventNotFound };
  }
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.published };
}

export async function unpublishEventAction(slug: string, eventId: string): Promise<MutationResult> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const id = idSchema.safeParse(eventId);
  if (!id.success) return { ok: false, error: e.eventNotFound };

  const result = await getDb().transaction((tx) =>
    unpublishEvent(tx, { orgId: org.id, eventId: id.data, actorId: user.id }),
  );
  if (!result.ok) {
    const error = result.reason === "has_sales" ? e.hasSales : result.reason === "not_published" ? e.notPublished : e.eventNotFound;
    return { ok: false, error };
  }
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.unpublished };
}

const coverSchema = z.object({
  eventId: z.uuid(),
  cover: z.instanceof(File),
});

/**
 * Upload plakátu (krok 13). Typ se ověřuje podle magic bytes v `lib/storage/event-cover.ts`,
 * cesta začíná `organization_id` z guardu; akce musí patřit organizaci.
 */
export async function uploadEventCoverAction(
  slug: string,
  eventId: string,
  _prev: OrgFormState,
  formData: FormData,
): Promise<OrgFormState> {
  const { user, org } = await requireOrgRoleBySlug(slug, EDIT_ROLES);
  const parsed = coverSchema.safeParse({ eventId, cover: formData.get("cover") });
  if (!parsed.success) {
    const badId = parsed.error.issues.some((i) => i.path[0] === "eventId");
    return { error: badId ? e.eventNotFound : e.coverMissing };
  }
  const file = parsed.data.cover;
  if (file.size === 0) return { error: e.coverMissing };
  // před načtením do paměti; přesnou kontrolu dělá validateCover nad bajty
  if (file.size > MAX_COVER_BYTES) return { error: e.coverTooLarge };

  let result;
  try {
    result = await setEventCover(getDb(), createSupabaseCoverStorage(), {
      orgId: org.id,
      eventId: parsed.data.eventId,
      actorId: user.id,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  } catch {
    return { error: e.coverUploadFailed };
  }
  if (!result.ok) {
    const error =
      result.reason === "not_found"
        ? e.eventNotFound
        : result.reason === "too_large"
          ? e.coverTooLarge
          : result.reason === "empty"
            ? e.coverMissing
            : e.coverInvalidType;
    return { error };
  }
  revalidatePath(`/admin/${org.slug}/events`, "layout");
  return { ok: true, message: cs.eventAdmin.coverSaved };
}
