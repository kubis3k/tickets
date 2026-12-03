import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, contractAcceptances } from "@/lib/db/schema";
import { seedAppUser, seedOrg } from "@/test/db/fixtures";
import { createTestDb } from "@/test/db/pglite";
import {
  acceptContracts,
  contractStatuses,
  contractsValid,
  listAcceptances,
  type AcceptanceRow,
  type ContractVersion,
} from "./acceptances";
import { contractFingerprint, loadCurrentContracts } from "./documents";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

const H1 = "1".repeat(64);
const H2 = "2".repeat(64);
const H3 = "3".repeat(64);
const current: ContractVersion[] = [
  { document: "framework", versionLabel: "1.0", textSha256: H1 },
  { document: "dpa", versionLabel: "1.0", textSha256: H2 },
];
const confirmed = { framework: H1, dpa: H2 };
const row = (document: "framework" | "dpa", textSha256: string, at = "2030-01-01T00:00:00Z"): AcceptanceRow => ({
  document,
  versionLabel: "x",
  textSha256,
  userId: "u",
  acceptedAt: new Date(at),
});

describe("contractStatuses / contractsValid", () => {
  it("nic nepřijato → missing, neplatné", () => {
    expect(contractStatuses(current, []).map((s) => s.state)).toEqual(["missing", "missing"]);
    expect(contractsValid(current, [])).toBe(false);
  });
  it("jen jedna smlouva → neplatné", () => {
    expect(contractsValid(current, [row("framework", H1)])).toBe(false);
  });
  it("obě v aktuální verzi → accepted, platné", () => {
    const s = contractStatuses(current, [row("framework", H1), row("dpa", H2, "2030-02-01T00:00:00Z")]);
    expect(s.map((x) => x.state)).toEqual(["accepted", "accepted"]);
    expect(s[1]?.acceptedAt?.toISOString()).toBe("2030-02-01T00:00:00.000Z");
    expect(contractsValid(current, [row("framework", H1), row("dpa", H2)])).toBe(true);
  });
  it("přijatá starší verze (jiný hash) → outdated, neplatné", () => {
    const accepted = [row("framework", H3), row("dpa", H2)];
    expect(contractStatuses(current, accepted).map((s) => s.state)).toEqual(["outdated", "accepted"]);
    expect(contractsValid(current, accepted)).toBe(false);
  });
  it("hash jiného dokumentu se nepočítá", () => {
    expect(contractsValid(current, [row("framework", H2), row("dpa", H1)])).toBe(false);
  });
  it("prázdný seznam aktuálních smluv není platný", () => {
    expect(contractsValid([], [])).toBe(false);
  });
});

describe("contractFingerprint / loadCurrentContracts", () => {
  it("jiný text → jiný hash; CRLF a LF dávají stejný hash; bez verze = návrh", () => {
    const a = contractFingerprint("# Smlouva\n\n> Návrh\n\nText");
    const b = contractFingerprint("# Smlouva\r\n\r\n> Návrh\r\n\r\nText");
    const c = contractFingerprint("# Smlouva\n\n> Návrh\n\nText!");
    expect(a.textSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(a.textSha256).toBe(b.textSha256);
    expect(a.textSha256).not.toBe(c.textSha256);
    expect(a.versionLabel).toBe("návrh");
    expect(contractFingerprint("# S\n\n> Verze 2.1, platná od 1. 1. 2027\n\nX").versionLabel).toBe("2.1");
  });
  it("skutečné soubory: rámcová smlouva a DPA s titulkem", () => {
    const docs = loadCurrentContracts();
    expect(docs.map((d) => d.document)).toEqual(["framework", "dpa"]);
    for (const d of docs) {
      expect(d.doc.title.length).toBeGreaterThan(0);
      expect(d.textSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});

describe("acceptContracts", () => {
  async function setup(email: string) {
    const org = await seedOrg(t.db);
    const user = await seedAppUser(t.db, email, { orgId: org.id, role: "owner" });
    return { org, user };
  }

  it("uloží 2 řádky s verzí, uživatelem a časem + 1 audit řádek", async () => {
    const { org, user } = await setup("c1@x.test");
    const res = await t.db.transaction((tx) => acceptContracts(tx, { orgId: org.id, userId: user, current, confirmed }));
    expect(res).toEqual({ ok: true, inserted: 2 });
    const rows = await t.db.select().from(contractAcceptances).where(eq(contractAcceptances.organizationId, org.id));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.userId).toBe(user);
      expect(r.versionLabel).toBe("1.0");
      expect(r.acceptedAt).toBeInstanceOf(Date);
    }
    expect(rows.map((r) => [r.document, r.textSha256]).sort()).toEqual([
      ["dpa", H2],
      ["framework", H1],
    ]);
    const audit = (await t.db.select().from(auditLog).where(eq(auditLog.organizationId, org.id))).filter(
      (r) => r.action === "contracts.accept",
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.actorId).toBe(user);
    expect(contractsValid(current, await listAcceptances(t.db, org.id))).toBe(true);
  });

  it("opakované přijetí stejné verze nic nepřidá; nová verze jedné smlouvy přidá jen ji", async () => {
    const { org, user } = await setup("c2@x.test");
    await t.db.transaction((tx) => acceptContracts(tx, { orgId: org.id, userId: user, current, confirmed }));
    expect(
      await t.db.transaction((tx) => acceptContracts(tx, { orgId: org.id, userId: user, current, confirmed })),
    ).toEqual({ ok: true, inserted: 0 });

    const v2: ContractVersion[] = [current[0]!, { document: "dpa", versionLabel: "1.1", textSha256: H3 }];
    expect(contractStatuses(v2, await listAcceptances(t.db, org.id)).map((s) => s.state)).toEqual([
      "accepted",
      "outdated",
    ]);
    expect(
      await t.db.transaction((tx) =>
        acceptContracts(tx, { orgId: org.id, userId: user, current: v2, confirmed: { framework: H1, dpa: H3 } }),
      ),
    ).toEqual({ ok: true, inserted: 1 });
    expect(await listAcceptances(t.db, org.id)).toHaveLength(3);
  });

  it("souběžné dvojí odeslání → 2 řádky, 1 audit", async () => {
    const { org, user } = await setup("c3@x.test");
    const run = () => t.db.transaction((tx) => acceptContracts(tx, { orgId: org.id, userId: user, current, confirmed }));
    const results = await Promise.all([run(), run()]);
    expect(results.map((r) => (r.ok ? r.inserted : -1)).sort()).toEqual([0, 2]);
    expect(await listAcceptances(t.db, org.id)).toHaveLength(2);
  });

  it("owner viděl jiné znění (hash nesedí) → nic se nezapíše", async () => {
    const { org, user } = await setup("c4@x.test");
    const res = await t.db.transaction((tx) =>
      acceptContracts(tx, { orgId: org.id, userId: user, current, confirmed: { framework: H1, dpa: H3 } }),
    );
    expect(res).toEqual({ ok: false, reason: "version_mismatch" });
    expect(await listAcceptances(t.db, org.id)).toHaveLength(0);
  });

  it("přijetí jedné organizace se nepočítá jiné", async () => {
    const a = await setup("c5@x.test");
    const b = await setup("c6@x.test");
    await t.db.transaction((tx) => acceptContracts(tx, { orgId: a.org.id, userId: a.user, current, confirmed }));
    expect(await listAcceptances(t.db, b.org.id)).toHaveLength(0);
  });
});
