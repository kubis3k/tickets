import { describe, expect, it } from "vitest";
import {
  ADMIN_LEGAL_FILES,
  LEGAL_FILES,
  type AdminLegalFile,
  type LegalFile,
  parseLegalDoc,
  readAdminLegalRaw,
  readLegalDoc,
} from "./load";

describe("readLegalDoc (skutečné soubory)", () => {
  it.each(["01_VOP_ZAKAZNICI.md", "04_ZASADY_OU.md"] as const)("%s: verze 0.1, bez data", (file) => {
    const doc = readLegalDoc(file);
    expect(doc.title.length).toBeGreaterThan(0);
    expect(doc.version).toBe("0.1");
    expect(doc.effectiveFrom).toBeNull();
    expect(doc.body.startsWith("## 1.")).toBe(true);
    expect(doc.body).not.toMatch(/^# /m);
  });

  it("05_COOKIES.md: bez verze, blockquote odstraněn", () => {
    const doc = readLegalDoc("05_COOKIES.md");
    expect(doc.version).toBeNull();
    expect(doc.body.startsWith(">")).toBe(false);
  });

  it("05_COOKIES.md: interní část pro vývoj se nezobrazí", () => {
    const doc = readLegalDoc("05_COOKIES.md");
    expect(doc.body).toContain("## Část A");
    expect(doc.body).not.toMatch(/pro vývoj/i);
    expect(doc.body).not.toContain("### Lišta");
  });

  it("odmítne soubor mimo whitelist", () => {
    expect(() => readLegalDoc("../../.env" as LegalFile)).toThrow();
  });
});

describe("parseLegalDoc", () => {
  it("parsuje verzi a datum, CRLF", () => {
    const doc = parseLegalDoc("# T\r\n\r\n> Návrh. Verze 1.2, platná od 1. 1. 2027.\r\n\r\n## 1. A\r\n");
    expect(doc).toEqual({ title: "T", version: "1.2", effectiveFrom: "1. 1. 2027", body: "## 1. A" });
  });
  it("placeholder [DATUM] → null", () => {
    expect(parseLegalDoc("# T\n\n> Verze 0.1, platná od [DATUM].\n\nx").effectiveFrom).toBeNull();
  });
});

describe("smlouvy pořadatele jen pro admin", () => {
  it("veřejný whitelist neobsahuje smlouvy pořadatele a readLegalDoc je odmítne", () => {
    for (const f of ADMIN_LEGAL_FILES) {
      expect(LEGAL_FILES as readonly string[]).not.toContain(f);
      expect(() => readLegalDoc(f as unknown as LegalFile)).toThrow();
    }
  });
  it("readAdminLegalRaw čte jen whitelist a normalizuje konce řádků", () => {
    expect(readAdminLegalRaw("02_SMLOUVA_PORADATEL.md")).not.toMatch(/\r/);
    expect(() => readAdminLegalRaw("01_VOP_ZAKAZNICI.md" as AdminLegalFile)).toThrow();
    expect(() => readAdminLegalRaw("../../.env" as AdminLegalFile)).toThrow();
  });
});
