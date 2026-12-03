import { desc, eq } from "drizzle-orm";
import { recordAudit } from "@/lib/audit/record";
import { contractAcceptances, organizations } from "@/lib/db/schema";
import type { contractDocument } from "@/lib/db/schema/enums";
import type { AnyDb, AnyTx } from "@/lib/db/types";

/**
 * Přijetí rámcové smlouvy a DPA pořadatelem (PHASE_1 R6, legal §7 „Admin pořadatele").
 * `contract_acceptances` je append-only evidence: verze = štítek + sha256 textu, uživatel, čas.
 * Platné přijetí = existuje řádek se stejným hashem jako aktuální text.
 */

export type ContractDocument = (typeof contractDocument.enumValues)[number];

export type ContractVersion = { document: ContractDocument; versionLabel: string; textSha256: string };

export type AcceptanceRow = {
  document: ContractDocument;
  versionLabel: string;
  textSha256: string;
  userId: string;
  acceptedAt: Date;
};

/** missing = nikdy nepřijato; outdated = přijatá starší verze; accepted = přijatá aktuální verze */
export type ContractState = "missing" | "outdated" | "accepted";

export type ContractStatus = { document: ContractDocument; state: ContractState; acceptedAt: Date | null };

/** Čistá funkce: stav každé aktuální smlouvy podle přijetí organizace. */
export function contractStatuses(
  current: readonly ContractVersion[],
  accepted: readonly AcceptanceRow[],
): ContractStatus[] {
  return current.map((c) => {
    const rows = accepted.filter((a) => a.document === c.document);
    const match = rows
      .filter((a) => a.textSha256 === c.textSha256)
      .sort((a, b) => b.acceptedAt.getTime() - a.acceptedAt.getTime())[0];
    if (match) return { document: c.document, state: "accepted", acceptedAt: match.acceptedAt };
    return { document: c.document, state: rows.length > 0 ? "outdated" : "missing", acceptedAt: null };
  });
}

/** Obě smlouvy přijaté v aktuálním znění (podmínka zveřejnění akce). */
export function contractsValid(current: readonly ContractVersion[], accepted: readonly AcceptanceRow[]): boolean {
  return current.length > 0 && contractStatuses(current, accepted).every((s) => s.state === "accepted");
}

/** Přijetí organizace, nejnovější první. Vždy filtrováno `organization_id`. */
export async function listAcceptances(db: AnyDb, orgId: string): Promise<AcceptanceRow[]> {
  return db
    .select({
      document: contractAcceptances.document,
      versionLabel: contractAcceptances.versionLabel,
      textSha256: contractAcceptances.textSha256,
      userId: contractAcceptances.userId,
      acceptedAt: contractAcceptances.acceptedAt,
    })
    .from(contractAcceptances)
    .where(eq(contractAcceptances.organizationId, orgId))
    .orderBy(desc(contractAcceptances.acceptedAt));
}

export type AcceptContractsResult =
  | { ok: true; inserted: number }
  | { ok: false; reason: "not_found" | "version_mismatch" };

/**
 * Zapíše přijetí aktuálních verzí, které organizace ještě nemá (obvykle 2 řádky) + 1 audit řádek.
 * `confirmed` = hashe textů, které owner viděl na stránce; když se mezitím text změnil, nic se
 * nezapíše (přijal by jiné znění). Řádek organizace se zamkne, takže dvojí odeslání nezdvojí řádky.
 */
export async function acceptContracts(
  tx: AnyTx,
  input: {
    orgId: string;
    userId: string;
    current: readonly ContractVersion[];
    confirmed: Readonly<Record<ContractDocument, string>>;
  },
): Promise<AcceptContractsResult> {
  const { orgId, userId, current, confirmed } = input;
  if (current.length === 0 || current.some((c) => confirmed[c.document] !== c.textSha256)) {
    return { ok: false, reason: "version_mismatch" };
  }

  const [org] = await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .for("update");
  if (!org) return { ok: false, reason: "not_found" };

  const statuses = contractStatuses(current, await listAcceptances(tx, orgId));
  const pending = current.filter((c) => statuses.find((s) => s.document === c.document)?.state !== "accepted");
  if (pending.length === 0) return { ok: true, inserted: 0 };

  await tx.insert(contractAcceptances).values(
    pending.map((c) => ({
      organizationId: orgId,
      userId,
      document: c.document,
      versionLabel: c.versionLabel,
      textSha256: c.textSha256,
    })),
  );
  await recordAudit(tx, {
    actorId: userId,
    organizationId: orgId,
    action: "contracts.accept",
    entity: "organization",
    entityId: orgId,
    diff: Object.fromEntries(
      pending.map((c) => [c.document, { versionLabel: c.versionLabel, sha256: c.textSha256 }]),
    ),
  });
  return { ok: true, inserted: pending.length };
}
