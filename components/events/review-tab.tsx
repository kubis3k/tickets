import { Check, CircleAlert } from "lucide-react";
import Link from "next/link";
import { MutationButton } from "@/components/forms/mutation-button";
import { SpecForm, type SpecFormAction } from "@/components/forms/spec-form";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { ChecklistItem, ChecklistKey } from "@/lib/events/publish";
import { cs } from "@/lib/i18n/cs";
import type { MutationResult } from "@/lib/orgs/state";
import { publishFields } from "./fields";

export type ReviewTabActions = {
  publish: SpecFormAction;
  unpublish: () => Promise<MutationResult>;
};

const t = cs.eventUi.review;

/** Položky checklistu vedoucí do Nastavení organizace smí otevřít jen vlastník (staff → 403). */
function isSettingsLink(href: string): boolean {
  return href.includes("/settings");
}

export function ReviewTab({
  order,
  status,
  missing,
  canOpenSettings,
  publicPath,
  actions,
}: {
  /** Pořadí položek (`CHECKLIST_ORDER`); předává server, aby se sem netáhl kód s DB. */
  order: readonly ChecklistKey[];
  status: "draft" | "published" | "sold_out" | "ended" | "cancelled";
  missing: readonly ChecklistItem[];
  canOpenSettings: boolean;
  /** `/{org}/{akce}`; stránka ve F1 ještě neexistuje. */
  publicPath: string;
  actions: ReviewTabActions;
}) {
  const missingByKey = new Map(missing.map((m) => [m.key, m]));
  const published = status === "published" || status === "sold_out";
  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <h2 className="font-display text-xl text-ink">{t.title}</h2>
          <p className="text-sm text-muted">{missing.length === 0 ? t.allDone : t.intro}</p>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-line">
            {order.map((key) => {
              const item = missingByKey.get(key);
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {item ? (
                      <CircleAlert className="size-5 shrink-0 text-danger" aria-hidden="true" />
                    ) : (
                      <Check className="size-5 shrink-0 text-success-fg" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{cs.eventAdmin.checklist[key]}</p>
                      <p className={item ? "text-xs text-danger" : "text-xs text-success-fg"}>
                        {item ? t.missing : t.done}
                      </p>
                    </div>
                  </div>
                  {item ? (
                    isSettingsLink(item.href) && !canOpenSettings ? (
                      <span className="text-xs text-muted">{t.ownerOnly}</span>
                    ) : (
                      <Link href={item.href} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                        {t.fix}
                      </Link>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {status === "draft" ? (
        <Card>
          <CardHeader>
            <h2 className="font-display text-xl text-ink">{t.publishTitle}</h2>
            <p className="text-sm text-muted">{t.publishHint}</p>
          </CardHeader>
          <CardContent>
            <SpecForm
              action={actions.publish}
              fields={publishFields()}
              submitLabel={cs.eventAdmin.publish.submit}
              disabled={missing.length > 0}
            />
          </CardContent>
        </Card>
      ) : published ? (
        <>
          <Card>
            <CardHeader>
              <h2 className="font-display text-xl text-ink">{t.publishedTitle}</h2>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted">{t.publicAddress}</p>
              <p className="break-all font-mono text-sm font-semibold text-ink">{publicPath}</p>
              <p className="rounded-control bg-canvas p-3 text-sm text-ink">{t.publicSoon}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <h2 className="font-display text-xl text-ink">{t.unpublishTitle}</h2>
              <p className="text-sm text-muted">{t.unpublishHint}</p>
            </CardHeader>
            <CardContent>
              <MutationButton action={actions.unpublish} label={cs.eventAdmin.publish.unpublish} confirm />
            </CardContent>
          </Card>
        </>
      ) : (
        <p className="text-sm text-muted">{t.notPublishable}</p>
      )}
    </div>
  );
}
