"use client";

import { CheckEmail } from "@/components/auth/check-email";

/** Klientský obal: handlery nelze předat ze serverové komponenty dev stránky. */
export function CheckEmailDemo({ email }: { email: string }) {
  return (
    <CheckEmail
      email={email}
      onResend={async () => ({ ok: true })}
      onChangeEmail={() => {}}
    />
  );
}
