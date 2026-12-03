import { AcceptContractsForm } from "@/components/contracts/accept-contracts-form";
import { LegalDocument } from "@/components/legal/legal-document";
import { Badge } from "@/components/ui/badge";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { contractStatuses, contractsValid, listAcceptances, type ContractState } from "@/lib/contracts/acceptances";
import { loadCurrentContracts } from "@/lib/contracts/documents";
import { getDb } from "@/lib/db/client";
import { formatCzDate } from "@/lib/email/templates/Invite";
import { cs } from "@/lib/i18n/cs";
import { acceptContractsAction } from "./actions";

const BADGE: Record<ContractState, "draft" | "accent" | "on_sale"> = {
  missing: "draft",
  outdated: "accent",
  accepted: "on_sale",
};

/** Smlouvy pořadatele (PHASE_1 krok 11). Minimální UI; plné UI je krok 14. */
export default async function OrgContractsPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { org, role } = await requireOrgRoleBySlug((await params).orgSlug, ["owner"]);
  const t = cs.contracts;
  const current = loadCurrentContracts();
  const accepted = await listAcceptances(getDb(), org.id);
  const statuses = contractStatuses(current, accepted);
  const valid = contractsValid(current, accepted);
  const hash = (d: "framework" | "dpa") => current.find((c) => c.document === d)?.textSha256 ?? "";

  return (
    <main className="space-y-6">
      <h1 className="font-display text-[32px]">{t.title}</h1>
      <p className="text-sm">{t.intro}</p>
      {current.map((c) => {
        const status = statuses.find((s) => s.document === c.document);
        return (
          <section key={c.document} aria-labelledby={`contract-${c.document}`} className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id={`contract-${c.document}`} className="text-lg font-semibold">
                {t.documents[c.document]}
              </h2>
              {status ? <Badge variant={BADGE[status.state]}>{t.states[status.state]}</Badge> : null}
              <span className="text-xs text-muted">{t.version(c.versionLabel)}</span>
              {status?.acceptedAt ? (
                <span className="text-xs text-muted">{t.acceptedAt(formatCzDate(status.acceptedAt))}</span>
              ) : null}
            </div>
            <div className="max-h-96 overflow-y-auto rounded-card border border-line-strong p-4">
              <LegalDocument doc={c.doc} />
            </div>
          </section>
        );
      })}
      {valid ? (
        <p role="status" className="text-sm text-success-fg">
          {t.allAccepted}
        </p>
      ) : role !== "owner" ? (
        <p role="status" className="text-sm text-muted">
          {t.adminReadOnly}
        </p>
      ) : (
        <AcceptContractsForm
          action={acceptContractsAction.bind(null, org.slug)}
          frameworkSha256={hash("framework")}
          dpaSha256={hash("dpa")}
        />
      )}
    </main>
  );
}
