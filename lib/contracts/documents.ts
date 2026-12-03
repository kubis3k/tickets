import "server-only";
import { createHash } from "node:crypto";
import { parseLegalDoc, readAdminLegalRaw, type AdminLegalFile, type LegalDoc } from "@/lib/legal/load";
import type { ContractDocument, ContractVersion } from "./acceptances";

/** Dokument smlouvy → soubor v `docs/legal` (jediné místo mapování). */
export const CONTRACT_FILES: Readonly<Record<ContractDocument, AdminLegalFile>> = {
  framework: "02_SMLOUVA_PORADATEL.md",
  dpa: "03_SMLOUVA_ZPRACOVANI_OU.md",
};

export const CONTRACT_ORDER: readonly ContractDocument[] = ["framework", "dpa"];

/** Štítek, když dokument nemá „Verze X" v hlavičce (návrh před právní revizí). */
export const DRAFT_VERSION_LABEL = "návrh";

export type CurrentContract = ContractVersion & { doc: LegalDoc };

/**
 * Otisk verze: štítek z hlavičky (nebo „návrh") + sha256 celého textu. Jakákoli změna textu =
 * nový hash = nová verze, kterou musí owner přijmout znovu.
 */
export function contractFingerprint(raw: string): { versionLabel: string; textSha256: string; doc: LegalDoc } {
  const text = raw.replace(/\r\n?/g, "\n");
  const doc = parseLegalDoc(text);
  return {
    versionLabel: doc.version ?? DRAFT_VERSION_LABEL,
    textSha256: createHash("sha256").update(text, "utf8").digest("hex"),
    doc,
  };
}

/** Aktuální znění obou smluv (čte se ze souborů při každém požadavku). */
export function loadCurrentContracts(read: (file: AdminLegalFile) => string = readAdminLegalRaw): CurrentContract[] {
  return CONTRACT_ORDER.map((document) => ({ document, ...contractFingerprint(read(CONTRACT_FILES[document])) }));
}
