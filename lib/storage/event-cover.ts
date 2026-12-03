import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { events } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";
import { EVENT_COVERS_BUCKET, type CoverStorage } from "./cover-storage";

/**
 * Plakát akce (PHASE_1 R3, krok 13): jen JPEG, PNG, WebP do 4 MB, typ podle magic bytes (ne podle
 * přípony ani `Content-Type` od klienta). Cesta `{organizationId}/{eventId}/{uuid}.{ext}`, kde
 * `organizationId` je vždy z guardu. Do `events.cover_image` jde jen cesta, URL se skládá při renderu.
 */

export const MAX_COVER_BYTES = 4 * 1024 * 1024;

export type CoverType = { ext: "jpg" | "png" | "webp"; contentType: "image/jpeg" | "image/png" | "image/webp" };

const startsWith = (bytes: Uint8Array, sig: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);

/** Typ obrázku podle magic bytes; cokoli jiného (SVG, HTML, GIF, …) → null. */
export function detectCoverType(bytes: Uint8Array): CoverType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { ext: "jpg", contentType: "image/jpeg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: "png", contentType: "image/png" };
  // RIFF....WEBP
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { ext: "webp", contentType: "image/webp" };
  }
  return null;
}

export type CoverValidation = { ok: true; type: CoverType } | { ok: false; reason: "empty" | "too_large" | "invalid_type" };

export function validateCover(bytes: Uint8Array): CoverValidation {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > MAX_COVER_BYTES) return { ok: false, reason: "too_large" };
  const type = detectCoverType(bytes);
  return type ? { ok: true, type } : { ok: false, reason: "invalid_type" };
}

export const coverPrefix = (orgId: string, eventId: string): string => `${orgId}/${eventId}/`;

export function coverPath(orgId: string, eventId: string, id: string, ext: CoverType["ext"]): string {
  return `${coverPrefix(orgId, eventId)}${id}.${ext}`;
}

/** Veřejná URL plakátu pro render (bucket je veřejný); `supabaseUrl` = `NEXT_PUBLIC_SUPABASE_URL`. */
export function coverPublicUrl(supabaseUrl: string, path: string): string {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return new URL(`/storage/v1/object/public/${EVENT_COVERS_BUCKET}/${encoded}`, supabaseUrl).toString();
}

export type SetCoverResult =
  | { ok: true; path: string }
  | { ok: false; reason: "not_found" | "empty" | "too_large" | "invalid_type" };

/**
 * Nahraje plakát a uloží cestu. Pořadí: validace → ověření, že akce patří organizaci → upload
 * (síť mimo tx) → krátká tx (`FOR UPDATE` akce, zápis cesty, audit) → smazání předchozího
 * souboru akce. Selže-li tx, nově nahraný soubor se smaže. Mazání starého souboru je best effort
 * (osiřelý soubor nevadí, cesta v DB je vždy platná) a maže se jen cesta pod prefixem akce.
 */
export async function setEventCover(
  db: AnyDb,
  storage: CoverStorage,
  params: { orgId: string; eventId: string; actorId: string; bytes: Uint8Array; newId?: string },
): Promise<SetCoverResult> {
  const { orgId, eventId, actorId, bytes } = params;
  const valid = validateCover(bytes);
  if (!valid.ok) return valid;

  const [owned] = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)));
  if (!owned) return { ok: false, reason: "not_found" };

  const path = coverPath(orgId, eventId, params.newId ?? randomUUID(), valid.type.ext);
  await storage.upload(path, bytes, valid.type.contentType);

  let previous: string | null;
  try {
    const result = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ coverImage: events.coverImage })
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)))
        .for("update");
      if (!current) return null;
      await tx
        .update(events)
        .set({ coverImage: path, updatedAt: sql`now()` })
        .where(and(eq(events.id, eventId), eq(events.organizationId, orgId)));
      await recordAudit(tx, {
        actorId,
        organizationId: orgId,
        action: "event.cover_update",
        entity: "event",
        entityId: eventId,
        diff: { coverImage: { from: current.coverImage, to: path } },
      });
      return { previous: current.coverImage };
    });
    if (!result) {
      await storage.remove([path]).catch(() => undefined);
      return { ok: false, reason: "not_found" };
    }
    previous = result.previous;
  } catch (error) {
    await storage.remove([path]).catch(() => undefined);
    throw error;
  }

  if (previous && previous !== path && previous.startsWith(coverPrefix(orgId, eventId))) {
    await storage.remove([previous]).catch(() => {
      console.error("event cover: starý soubor se nepodařilo smazat");
    });
  }
  return { ok: true, path };
}
