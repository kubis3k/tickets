import { safeNext } from "@/lib/auth/redirect";

export const LOGIN_ERRORS = ["expired", "callback", "no_account"] as const;

export type LoginError = (typeof LOGIN_ERRORS)[number];

/** Kódy Supabase (error.code z auth-js i query `error_code`), které znamenají „odkaz vypršel nebo už byl použit“. */
const EXPIRED_AUTH_CODES: ReadonlySet<string> = new Set([
  "otp_expired",
  "flow_state_expired",
  "flow_state_not_found",
]);

export function isExpiredAuthCode(code: unknown): boolean {
  return typeof code === "string" && EXPIRED_AUTH_CODES.has(code);
}

/**
 * Hodnota `?error=` → známý kód. Chybějící param → null, neznámá hodnota → "callback".
 * Surová hodnota se nikdy nezobrazuje, jen se mapuje na text z enumu.
 */
export function parseLoginError(value: unknown): LoginError | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string" && (LOGIN_ERRORS as readonly string[]).includes(raw)) {
    return raw as LoginError;
  }
  return "callback";
}

/** `/login?error=<kód>`; `next` se přidá jen když projde safeNext. */
export function loginErrorUrl(code: LoginError, next?: string | null): string {
  const query = new URLSearchParams({ error: code });
  const safe = safeNext(next, "");
  if (safe) query.set("next", safe);
  return `/login?${query.toString()}`;
}
