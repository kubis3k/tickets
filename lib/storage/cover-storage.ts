/**
 * Úložiště plakátů akcí za rozhraním (PHASE_1 R3). Produkční implementace je Supabase Storage
 * (`supabase-cover-storage.ts`), testy používají `createFakeCoverStorage()` bez sítě.
 */

export const EVENT_COVERS_BUCKET = "event-covers";

export interface CoverStorage {
  /** Nahraje nový soubor; existující cestu nepřepisuje (cesta obsahuje náhodné uuid). */
  upload(path: string, data: Uint8Array, contentType: string): Promise<void>;
  remove(paths: readonly string[]): Promise<void>;
}

export type FakeCoverStorage = CoverStorage & {
  readonly files: Map<string, { data: Uint8Array; contentType: string }>;
};

export function createFakeCoverStorage(
  options: { fail?: Partial<Record<"upload" | "remove", Error>> } = {},
): FakeCoverStorage {
  const files = new Map<string, { data: Uint8Array; contentType: string }>();
  return {
    files,
    async upload(path, data, contentType) {
      if (options.fail?.upload) throw options.fail.upload;
      if (files.has(path)) throw new Error("The resource already exists");
      files.set(path, { data, contentType });
    },
    async remove(paths) {
      if (options.fail?.remove) throw options.fail.remove;
      for (const p of paths) files.delete(p);
    },
  };
}
