import { eq, sql } from "drizzle-orm";
import { events } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";

/** Počet akcí organizace (jakýkoli stav); pro checklist pořadatele na Přehledu. */
export async function countEvents(db: AnyDb, orgId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(events)
    .where(eq(events.organizationId, orgId));
  return Number(row?.n ?? 0);
}
