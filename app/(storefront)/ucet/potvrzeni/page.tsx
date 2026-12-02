import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CustomerAuthShell } from "@/components/customer/auth-shell";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/config/brand";
import { CUSTOMER_LOGIN } from "@/lib/customers/paths";
import { getSessionEmail } from "@/lib/customers/service";
import { cs } from "@/lib/i18n/cs";
import { customerVerifySchema } from "@/lib/validation/customer-auth";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Token v Referer jen na vlastní doménu: "no-referrer" by u POSTu poslal `Origin: null` a verify by odmítl.
export const metadata: Metadata = {
  title: `${cs.customer.confirmButton} | ${brand.name}`,
  referrer: "same-origin",
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Mezikrok odkazu z e-mailu: GET nic nespotřebuje (skenery odkazů), potvrzení až POSTem. */
export default async function CustomerConfirmPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const parsed = customerVerifySchema.safeParse({
    token_hash: first(params.token_hash),
    type: first(params.type),
    next: first(params.next),
  });
  if (!parsed.success) redirect(`${CUSTOMER_LOGIN}?error=expired`);

  // E-mail z odkazu bez ověření tokenu neznáme: upozornění je obecné. Varování ukazuje jen
  // e-mail vlastní aktuální session (nic cizího se neprozradí).
  const sessionEmail = await getSessionEmail();
  const t = cs.customer;
  return (
    <CustomerAuthShell title={t.confirmTitle}>
      <p className="text-sm text-ink">{t.confirmNotice}</p>
      {sessionEmail ? (
        <p
          role="alert"
          className="rounded-control bg-warn-bg p-4 text-sm font-semibold break-words text-warn-fg"
        >
          {t.confirmOtherSession(sessionEmail)}
        </p>
      ) : null}
      <p className="text-sm text-muted">
        {parsed.data.type === "recovery" ? t.confirmRecoveryText : t.confirmSignupText}
      </p>
      <form method="post" action="/ucet/potvrzeni/verify" className="space-y-4">
        <input type="hidden" name="token_hash" value={parsed.data.token_hash} />
        <input type="hidden" name="type" value={parsed.data.type} />
        {parsed.data.next ? <input type="hidden" name="next" value={parsed.data.next} /> : null}
        <Button type="submit" className="w-full">
          {t.confirmButton}
        </Button>
      </form>
    </CustomerAuthShell>
  );
}
