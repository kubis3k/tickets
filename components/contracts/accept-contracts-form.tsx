"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { cs } from "@/lib/i18n/cs";
import type { OrgFormState } from "@/lib/orgs/state";

/** Nepředvyplněný checkbox + hashe zobrazeného znění (server je porovná s aktuálním textem). */
export function AcceptContractsForm({
  action,
  frameworkSha256,
  dpaSha256,
}: {
  action: (prev: OrgFormState, formData: FormData) => Promise<OrgFormState>;
  frameworkSha256: string;
  dpaSha256: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const t = cs.contracts;
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="frameworkSha256" value={frameworkSha256} />
      <input type="hidden" name="dpaSha256" value={dpaSha256} />
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" name="accept" className="mt-1 size-5 accent-accent" />
        <span>{t.checkbox}</span>
      </label>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {t.submit}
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
