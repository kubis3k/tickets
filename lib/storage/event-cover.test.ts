import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, events } from "@/lib/db/schema";
import { seedEvent, seedOrgWithMember } from "@/test/db/event-fixtures";
import { createTestDb } from "@/test/db/pglite";
import { createFakeCoverStorage } from "./cover-storage";
import {
  MAX_COVER_BYTES,
  coverPublicUrl,
  detectCoverType,
  setEventCover,
  validateCover,
} from "./event-cover";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(32).fill(0)]);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
const text = (s: string) => new TextEncoder().encode(s);

describe("detectCoverType / validateCover", () => {
  it("JPEG, PNG, WebP podle magic bytes", () => {
    expect(detectCoverType(JPEG)).toEqual({ ext: "jpg", contentType: "image/jpeg" });
    expect(detectCoverType(PNG)).toEqual({ ext: "png", contentType: "image/png" });
    expect(detectCoverType(WEBP)).toEqual({ ext: "webp", contentType: "image/webp" });
  });

  it.each([
    ["SVG", text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ["HTML přejmenované na .jpg", text("<!doctype html><html><script>alert(1)</script></html>")],
    ["GIF", text("GIF89a......")],
    ["RIFF bez WEBP (WAV)", bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45)],
    ["useknutá hlavička JPEG", new Uint8Array([0xff, 0xd8])],
  ])("%s → invalid_type", (_n, data) => {
    expect(validateCover(data)).toEqual({ ok: false, reason: "invalid_type" });
  });

  it("prázdný soubor → empty; nad 5 MB → too_large; přesně 5 MB projde", () => {
    expect(validateCover(new Uint8Array())).toEqual({ ok: false, reason: "empty" });
    const big = new Uint8Array(MAX_COVER_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(validateCover(big)).toEqual({ ok: false, reason: "too_large" });
    const max = new Uint8Array(MAX_COVER_BYTES);
    max.set([0xff, 0xd8, 0xff]);
    expect(validateCover(max).ok).toBe(true);
  });

  it("coverPublicUrl skládá URL veřejného bucketu", () => {
    expect(coverPublicUrl("https://abc.supabase.co", "o/e/x.jpg")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/event-covers/o/e/x.jpg",
    );
  });
});

describe("setEventCover (PGlite + fake storage)", () => {
  const cover = async (id: string) => (await t.db.select().from(events).where(eq(events.id, id)))[0]!.coverImage;

  it("uloží jen cestu začínající organizationId, nahraje se správný typ, 1 audit", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id);
    const storage = createFakeCoverStorage();
    const res = await setEventCover(t.db, storage, { orgId: org.id, eventId, actorId: actor, bytes: PNG });
    expect(res.ok).toBe(true);
    const path = res.ok ? res.path : "";
    expect(path.startsWith(`${org.id}/${eventId}/`)).toBe(true);
    expect(path).toMatch(/\.png$/);
    expect(await cover(eventId)).toBe(path);
    expect(storage.files.get(path)?.contentType).toBe("image/png");
    const audit = (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, org.id))).filter(
      (r) => r.action === "event.cover_update",
    );
    expect(audit).toHaveLength(1);
  });

  it("výměna plakátu smaže předchozí soubor akce", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id);
    const storage = createFakeCoverStorage();
    const first = await setEventCover(t.db, storage, { orgId: org.id, eventId, actorId: actor, bytes: JPEG });
    const second = await setEventCover(t.db, storage, { orgId: org.id, eventId, actorId: actor, bytes: WEBP });
    expect(first.ok && second.ok).toBe(true);
    expect([...storage.files.keys()]).toEqual([second.ok ? second.path : ""]);
  });

  it("předchozí hodnota mimo prefix akce se nemaže", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id);
    const storage = createFakeCoverStorage();
    const foreign = "jina-org/jina-akce/x.jpg";
    storage.files.set(foreign, { data: JPEG, contentType: "image/jpeg" });
    await t.db.update(events).set({ coverImage: foreign }).where(eq(events.id, eventId));
    await setEventCover(t.db, storage, { orgId: org.id, eventId, actorId: actor, bytes: JPEG });
    expect(storage.files.has(foreign)).toBe(true);
  });

  it("akce cizí organizace → not_found, nic se nenahraje ani nezmění", async () => {
    const a = await seedOrgWithMember(t.db);
    const b = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, a.org.id);
    const storage = createFakeCoverStorage();
    expect(await setEventCover(t.db, storage, { orgId: b.org.id, eventId, actorId: b.actor, bytes: JPEG })).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(storage.files.size).toBe(0);
    expect(await cover(eventId)).toBeNull();
  });

  it("neplatný soubor → odmítnuto bez uploadu", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id);
    const storage = createFakeCoverStorage();
    const res = await setEventCover(t.db, storage, { orgId: org.id, eventId, actorId: actor, bytes: text("<svg/>") });
    expect(res).toEqual({ ok: false, reason: "invalid_type" });
    expect(storage.files.size).toBe(0);
  });

  it("chyba uploadu → výjimka, DB beze změny", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id);
    const storage = createFakeCoverStorage({ fail: { upload: new Error("storage down") } });
    await expect(setEventCover(t.db, storage, { orgId: org.id, eventId, actorId: actor, bytes: JPEG })).rejects.toThrow(
      "storage down",
    );
    expect(await cover(eventId)).toBeNull();
  });

  it("selže zápis do DB → nově nahraný soubor se smaže", async () => {
    const { org, actor } = await seedOrgWithMember(t.db);
    const eventId = await seedEvent(t.db, org.id);
    const storage = createFakeCoverStorage();
    const db = new Proxy(t.db, {
      get(target, prop) {
        if (prop === "transaction") return async () => Promise.reject(new Error("db down"));
        const value: unknown = Reflect.get(target, prop);
        return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
      },
    });
    await expect(setEventCover(db, storage, { orgId: org.id, eventId, actorId: actor, bytes: JPEG })).rejects.toThrow(
      "db down",
    );
    expect(storage.files.size).toBe(0);
  });
});
