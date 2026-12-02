"use client";

import type { LoginError } from "@/lib/auth/login-error";
import { cs } from "@/lib/i18n/cs";

function focusEmail(): void {
  const el = document.getElementById("ml-email") ?? document.getElementById("pw-email");
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.focus();
}

/** Hláška z enumu v cs.ts: věta + jeden krok. Surová hodnota `?error=` se nikdy nezobrazuje. */
export function LoginErrorAlert({ code }: { code: LoginError }) {
  const { text, action } = cs.auth.errors[code];
  return (
    <div role="alert" className="rounded-control bg-warn-bg text-warn-fg space-y-1 p-4 text-sm">
      <p className="font-semibold">{text}</p>
      {code === "no_account" ? (
        <p>{action}</p>
      ) : (
        <button type="button" onClick={focusEmail} className="inline-flex min-h-11 items-center font-semibold underline">
          {action}
        </button>
      )}
    </div>
  );
}
