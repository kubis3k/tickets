import { getClientEnv } from "@/lib/config/env.client";
import { coverPublicUrl } from "./event-cover";

/** Veřejná URL plakátu pro render; v DB je jen cesta (R3). `null` = akce nemá plakát. */
export function eventCoverUrl(path: string | null): string | null {
  if (path === null || path.trim() === "") return null;
  return coverPublicUrl(getClientEnv().NEXT_PUBLIC_SUPABASE_URL, path);
}
