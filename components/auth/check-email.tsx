"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { RESEND_COOLDOWN_SECONDS, remainingSeconds } from "@/lib/auth/resend-countdown";
import { cs } from "@/lib/i18n/cs";

type CheckEmailProps = {
  /** Adresa z klientského stavu; server ji nevrací. */
  email: string;
  /** Znovu odešle odkaz na stejnou adresu. */
  onResend: () => Promise<void> | void;
  /** Návrat k zadání jiného e-mailu. */
  onChangeEmail: () => void;
};

export function CheckEmail({ email, onResend, onChangeEmail }: CheckEmailProps) {
  const [readyAt, setReadyAt] = useState(() => Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
  const [remaining, setRemaining] = useState(RESEND_COOLDOWN_SECONDS);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const tick = () => setRemaining(remainingSeconds(readyAt, Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [readyAt]);

  function resend() {
    if (remaining > 0 || pending) return;
    startTransition(async () => {
      await onResend();
      setReadyAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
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
      <p aria-live="polite" className="text-muted text-sm">
        {remaining > 0 ? t.resendIn(remaining) : ""}
      </p>
      <Button type="button" variant="link" className="h-auto p-0" onClick={onChangeEmail}>
        {t.useOther}
      </Button>
    </div>
  );
}
