"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { OrgFormState } from "@/lib/orgs/state";

/** Tlačítko napojené na server action s chybou / potvrzením pod ním (jedna akce = jedno tlačítko). */
export function StripeActionForm({
  action,
  label,
  variant = "default",
}: {
  action: () => Promise<OrgFormState>;
  label: string;
  variant?: "default" | "secondary";
}) {
  const [state, formAction, pending] = useActionState(() => action(), {});
  return (
    <form action={formAction} className="space-y-2">
      <Button type="submit" variant={variant} disabled={pending} aria-busy={pending}>
        {label}
      </Button>
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state.ok && state.message ? (
        <p role="status" className="text-sm text-success-fg">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
