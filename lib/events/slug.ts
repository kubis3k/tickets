import { and, eq, like, or } from "drizzle-orm";
import { events } from "@/lib/db/schema";
import type { AnyTx } from "@/lib/db/types";
import { cs } from "@/lib/i18n/cs";

const MAX_SLUG = 60;

/** Název akce → slug (bez diakritiky, malá písmena, číslice a pomlčky). Prázdný → „akce". */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG)
    .replace(/-+$/g, "");
  return slug === "" ? cs.eventAdmin.defaultSlug : slug;
}

/** První volný slug ze seznamu obsazených: `base`, `base-2`, `base-3`, … */
export function pickFreeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * Unikátní slug akce v organizaci. Volat v transakci se zamčeným řádkem organizace
 * (`createDraftEvent` / `updateEvent`), jinak by dva souběžné zápisy mohly vybrat stejný slug
 * (unikátní index `(organization_id, slug)` by druhý zápis odmítl).
 */
export async function uniqueEventSlug(
  tx: AnyTx,
  orgId: string,
  name: string,
  exceptEventId?: string,
): Promise<string> {
  const base = slugify(name);
  const rows = await tx
    .select({ id: events.id, slug: events.slug })
    .from(events)
    .where(and(eq(events.organizationId, orgId), or(eq(events.slug, base), like(events.slug, `${base}-%`))));
  const taken = new Set(rows.filter((r) => r.id !== exceptEventId).map((r) => r.slug));
  return pickFreeSlug(base, taken);
}
