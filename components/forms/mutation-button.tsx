"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cs } from "@/lib/i18n/cs";
import type { MutationResult } from "@/lib/orgs/state";

/**
 * Tlačítko pro jednorázovou server action (smazat, ukončit, vrátit do konceptu, posunout vlnu).
 * `confirm` přidá druhý krok „Opravdu? Ano / Zrušit". Chyba z akce se ukáže pod tlačítkem;
 * po úspěchu stránku obnoví `revalidatePath` v akci.
 */
export function MutationButton({
  action,
  label,
  variant = "secondary",
  icon,
  confirm = false,
}: {
  action: () => Promise<MutationResult>;
  label: string;
  variant?: "secondary" | "destructive" | "ghost";
  /** Ikonové tlačítko (44 px) s `label` jako `aria-label`. */
  icon?: "up" | "down";
  confirm?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<MutationResult | null>(null);

  function run() {
    setAsking(false);
    setResult(null);
    startTransition(async () => {
      setResult(await action());
    });
  }

  const Icon = icon === "up" ? ArrowUp : icon === "down" ? ArrowDown : null;

  return (
    <div className="space-y-2">
      {asking ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
          <span className="text-sm font-semibold text-ink">{cs.eventUi.confirm.ask}</span>
          <Button type="button" size="sm" variant="destructive" onClick={run} disabled={pending}>
            {cs.eventUi.confirm.yes}
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => setAsking(false)}>
            {cs.eventUi.confirm.cancel}
          </Button>
        </div>
      ) : Icon ? (
        <Button
          type="button"
          size="icon"
          variant={variant}
          aria-label={label}
          aria-busy={pending}
          disabled={pending}
          onClick={confirm ? () => setAsking(true) : run}
        >
          <Icon aria-hidden="true" />
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant={variant}
          aria-busy={pending}
          disabled={pending}
          onClick={confirm ? () => setAsking(true) : run}
        >
          {label}
        </Button>
      )}
      {result && !result.ok ? (
        <p role="alert" className="text-sm text-danger">
          {result.error}
        </p>
      ) : null}
      {result && result.ok ? (
        <p role="status" className="text-sm text-success-fg">
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
