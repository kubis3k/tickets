"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { RESEND_COOLDOWN_SECONDS, remainingSeconds } from "@/lib/auth/resend-countdown";
import { cs } from "@/lib/i18n/cs";

type CheckEmailProps = {
  /** Adresa z klientského stavu; server ji nevrací. */
  email: string;
  /** Znovu odešle odkaz na stejnou adresu; vrací, zda se odeslání povedlo. */
  onResend: () => Promise<{ ok: boolean }>;
  /** Návrat k zadání jiného e-mailu. */
  onChangeEmail: () => void;
};

export function CheckEmail({ email, onResend, onChangeEmail }: CheckEmailProps) {
  const [readyAt, setReadyAt] = useState(() => Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
  const [remaining, setRemaining] = useState(RESEND_COOLDOWN_SECONDS);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const tick = () => setRemaining(remainingSeconds(readyAt, Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [readyAt]);

  function resend() {
    if (remaining > 0 || pending) return;
    startTransition(async () => {
      const result = await onResend();
      setFailed(!result.ok);
      // Při chybě se odpočet neresetuje.
      if (result.ok) setReadyAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    });
  }

  const t = cs.auth.checkEmail;

  return (
    <div className="space-y-4" data-testid="check-email">
      <h2 className="font-display text-2xl font-extrabold">{t.title}</h2>
      <p className="text-ink text-base font-semibold break-all">{email}</p>
      <p className="text-muted text-sm">{t.explanation}</p>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={remaining > 0 || pending}
        onClick={resend}
      >
        {t.resend}
      </Button>
      {failed ? (
        <p role="alert" className="text-danger text-sm">
          {t.resendFailed}
        </p>
      ) : null}
      {/* Odpočet bez live regionu (hlásil by se každou sekundu); oznamuje se jen změna stavu. */}
      <p className="text-muted text-sm">{remaining > 0 ? t.resendIn(remaining) : ""}</p>
      <p role="status" className="sr-only">
        {remaining === 0 ? t.resendReady : ""}
      </p>
      <Button
        type="button"
        variant="link"
        className="inline-flex h-auto min-h-11 items-center p-0"
        onClick={onChangeEmail}
      >
        {t.useOther}
      </Button>
    </div>
  );
}
