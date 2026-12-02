"use client";

import { useActionState, useState } from "react";
import { CheckEmail } from "@/components/auth/check-email";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LoginFormState } from "@/lib/auth/login-state";
import { cs } from "@/lib/i18n/cs";
import { sendMagicLinkAction, signInWithPasswordAction } from "./actions";

const initial: LoginFormState = {};

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<"link" | "password">("link");
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [pwState, pwAction, pwPending] = useActionState(signInWithPasswordAction, initial);
  const [mlState, mlAction, mlPending] = useActionState(
    async (prev: LoginFormState, formData: FormData): Promise<LoginFormState> => {
      const email = String(formData.get("email") ?? "").trim();
      const result = await sendMagicLinkAction(prev, formData);
      // Adresu drží jen klient; server ji nevrací.
      setSentEmail(result.message ? email : null);
      return result;
    },
    initial,
  );

  async function resend(email: string): Promise<void> {
    const data = new FormData();
    data.set("email", email);
    data.set("next", next);
    await sendMagicLinkAction(initial, data);
  }

  if (mode === "link" && sentEmail !== null) {
    return (
      <CheckEmail
        email={sentEmail}
        onResend={() => resend(sentEmail)}
        onChangeEmail={() => setSentEmail(null)}
      />
    );
  }

  if (mode === "password") {
    return (
      <div className="space-y-4">
        <form action={pwAction} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          <div className="space-y-2">
            <Label htmlFor="pw-email">{cs.auth.email}</Label>
            <Input id="pw-email" name="email" type="email" autoComplete="username" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw-password">{cs.auth.password}</Label>
            <Input
              id="pw-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          {pwState.error ? (
            <p role="alert" className="text-danger text-sm">
              {pwState.error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={pwPending}>
            {cs.auth.signIn}
          </Button>
        </form>
        <Button type="button" variant="link" className="h-auto p-0" onClick={() => setMode("link")}>
          {cs.auth.useMagicLink}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form action={mlAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <p className="text-muted text-sm">{cs.auth.magicLinkHint}</p>
        <div className="space-y-2">
          <Label htmlFor="ml-email">{cs.auth.email}</Label>
          <Input id="ml-email" name="email" type="email" autoComplete="email" required />
        </div>
        {mlState.error ? (
          <p role="alert" className="text-danger text-sm">
            {mlState.error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" className="w-full" disabled={mlPending}>
          {cs.auth.sendMagicLink}
        </Button>
      </form>
      <Button type="button" variant="link" className="h-auto p-0" onClick={() => setMode("password")}>
        {cs.auth.usePassword}
      </Button>
    </div>
  );
}
