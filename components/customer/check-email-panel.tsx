import Link from "next/link";
import { CUSTOMER_LOGIN } from "@/lib/customers/paths";
import { cs } from "@/lib/i18n/cs";
import { customerLinkClass } from "./auth-shell";

/** Stejná obrazovka pro registraci i obnovu hesla: neprozrazuje, zda účet existuje. */
export function CheckEmailPanel({ email }: { email: string }) {
  const t = cs.customer;
  return (
    <div className="space-y-4" data-testid="check-email" role="status">
      <h2 className="font-display text-2xl text-ink">{t.checkEmailTitle}</h2>
      <p className="text-base font-semibold break-all text-ink">{email}</p>
      <p className="text-sm text-muted">{t.checkEmailText}</p>
      <Link href={CUSTOMER_LOGIN} className={customerLinkClass}>
        {t.backToLogin}
      </Link>
    </div>
  );
}
