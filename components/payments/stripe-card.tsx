import { StripeActionForm } from "@/components/payments/stripe-action-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cs } from "@/lib/i18n/cs";
import type { AccountUiState } from "@/lib/payments/connect";
import type { OrgFormState } from "@/lib/orgs/state";
import { cn } from "@/lib/utils";

const STRIPE_EXPRESS_LOGIN = "https://connect.stripe.com/express_login";
const STRIPE_AGREEMENT = "https://stripe.com/legal/connect-account";

const BADGE: Record<AccountUiState, "draft" | "accent" | "on_sale" | "cancelled"> = {
  none: "draft",
  incomplete: "accent",
  pending: "accent",
  active: "on_sale",
  restricted: "cancelled",
};

/**
 * Karta Stripe v Nastavení → Platby (bez datového přístupu: stav, popisky chybějících údajů a čas
 * synchronizace dodá stránka, akce jsou server actions). Sdílí ji stránka i náhled `/_dev/ui`.
 */
export function StripeCard({
  state,
  requirementLabels,
  syncedAtLabel,
  syncError,
  start,
  refresh,
}: {
  state: AccountUiState;
  requirementLabels: readonly string[];
  /** Už složená věta „Naposledy zkontrolováno: …", nebo `null` = ještě nikdy. */
  syncedAtLabel: string | null;
  syncError: string | null;
  start: () => Promise<OrgFormState>;
  refresh: () => Promise<OrgFormState>;
}) {
  const t = cs.payments;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t.cardTitle}</CardTitle>
        <CardDescription>{t.cardIntro}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted">{t.stateLabel}</span>
          <Badge variant={BADGE[state]}>{t.states[state]}</Badge>
        </div>
        <p className="text-sm">{t.stateHint[state]}</p>

        {syncError ? (
          <p role="alert" className="text-sm text-danger">
            {syncError}
          </p>
        ) : null}

        {requirementLabels.length > 0 && state !== "active" ? (
          <section aria-labelledby="stripe-requirements" className="space-y-2 rounded-card bg-warn-bg p-4 text-warn-fg">
            <h2 id="stripe-requirements" className="text-sm font-semibold">
              {t.requirementsTitle}
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {requirementLabels.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="flex flex-wrap items-start gap-3">
          {state === "active" || state === "pending" ? (
            <a
              href={STRIPE_EXPRESS_LOGIN}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "default" }))}
            >
              {t.actions.open}
            </a>
          ) : (
            <StripeActionForm action={start} label={state === "none" ? t.actions.connect : t.actions.continue} />
          )}
          {state !== "none" ? <StripeActionForm action={refresh} label={t.actions.refresh} variant="secondary" /> : null}
        </div>

        <p className="text-xs text-muted">{syncedAtLabel ?? t.neverSynced}</p>
        <p className="text-xs text-muted">
          {t.agreementText}{" "}
          <a
            href={STRIPE_AGREEMENT}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm text-accent underline outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            {t.agreementLink}
          </a>
        </p>
      </CardContent>
    </Card>
  );
}
