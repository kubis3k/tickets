import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Jediné soubory, které se smí načíst. Cesta nikdy nepochází z URL. */
export const LEGAL_FILES = ["01_VOP_ZAKAZNICI.md", "04_ZASADY_OU.md", "05_COOKIES.md"] as const;
export type LegalFile = (typeof LEGAL_FILES)[number];

export type LegalDoc = {
  title: string;
  version: string | null;
  effectiveFrom: string | null;
  body: string;
};

/** Čistý parser: H1 = title, první blockquote = verze a datum; oba se z těla odstraní. */
export function parseLegalDoc(raw: string): LegalDoc {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  while (i < lines.length && lines[i]!.trim() === "") i++;

  let title = "";
  const h1 = /^#\s+(.+?)\s*$/.exec(lines[i] ?? "");
  if (h1) {
    title = h1[1]!;
    i++;
  }
  while (i < lines.length && lines[i]!.trim() === "") i++;

  const quote: string[] = [];
  while (i < lines.length && lines[i]!.startsWith(">")) {
    quote.push(lines[i]!.replace(/^>\s?/, ""));
    i++;
  }
  const quoteText = quote.join(" ");

  const versionMatch = /Verze\s+(\d+(?:\.\d+)*)/i.exec(quoteText);
  const dateMatch = /platná\s+od\s+(.+)$/i.exec(quoteText);
  const rawDate = dateMatch ? dateMatch[1]!.trim().replace(/\.$/, "").trim() : "";
  const effectiveFrom = rawDate === "" || rawDate.includes("[") ? null : rawDate;

  return {
    title,
    version: versionMatch ? versionMatch[1]! : null,
    effectiveFrom,
    body: stripInternalSections(lines.slice(i)).join("\n").trim(),
  };
}

/** Sekce `## … pro vývoj` jsou interní zadání pro vývojáře, na veřejný web nepatří. */
const INTERNAL_SECTION = /^##\s+.*pro\s+vývoj/i;

function stripInternalSections(lines: string[]): string[] {
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^##\s/.test(line)) skipping = INTERNAL_SECTION.test(line);
    if (!skipping) out.push(line);
  }
  return out;
}

export function readLegalDoc(file: LegalFile): LegalDoc {
  if (!(LEGAL_FILES as readonly string[]).includes(file)) {
    throw new Error("Neznámý právní dokument");
  }
  const raw = readFileSync(join(process.cwd(), "docs", "legal", file), "utf8");
  return parseLegalDoc(raw);
}

/**
 * Smlouvy pořadatele (PHASE_1 R6). Jen pro administraci (`settings/contracts`), nikdy pro veřejné
 * cesty: veřejný whitelist `LEGAL_FILES` se nerozšiřuje.
 */
export const ADMIN_LEGAL_FILES = ["02_SMLOUVA_PORADATEL.md", "03_SMLOUVA_ZPRACOVANI_OU.md"] as const;
export type AdminLegalFile = (typeof ADMIN_LEGAL_FILES)[number];

/** Syrový text smlouvy (pro otisk verze); konce řádků normalizované na `\n`. */
export function readAdminLegalRaw(file: AdminLegalFile): string {
  if (!(ADMIN_LEGAL_FILES as readonly string[]).includes(file)) {
    throw new Error("Neznámý právní dokument");
  }
  return readFileSync(join(process.cwd(), "docs", "legal", file), "utf8").replace(/\r\n?/g, "\n");
}
