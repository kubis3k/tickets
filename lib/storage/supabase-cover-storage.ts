import "server-only";
import { createSupabaseAdminClient } from "@/lib/auth/supabase-admin";
import { EVENT_COVERS_BUCKET, type CoverStorage } from "./cover-storage";

/**
 * Supabase Storage přes service role (upload jen ze server action po guardu). Veřejný bucket
 * `event-covers` zakládá člověk (limit 4 MB, MIME jpeg/png/webp). Chyby SDK se nepropagují s detailem.
 */
export function createSupabaseCoverStorage(): CoverStorage {
  const bucket = createSupabaseAdminClient().storage.from(EVENT_COVERS_BUCKET);
  return {
    async upload(path, data, contentType) {
      const { error } = await bucket.upload(path, data, { contentType, upsert: false, cacheControl: "31536000" });
      if (error) throw new Error("Nahrání plakátu selhalo");
    },
    async remove(paths) {
      if (paths.length === 0) return;
      const { error } = await bucket.remove([...paths]);
      if (error) throw new Error("Smazání plakátu selhalo");
    },
  };
}
