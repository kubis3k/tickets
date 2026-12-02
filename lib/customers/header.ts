/** Minimum z Supabase `User` pro hlavičku (bez DB, bez guardu; jen zobrazení). */
export type HeaderUserInput = {
  email?: string | null;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
};

export type HeaderAccount = { name: string | null; email: string; initial: string };

/**
 * Stav hlavičky ze session v prohlížeči. Není to autorizace: přístup k /ucet hlídá
 * `requireCustomer`. Nepotvrzený e-mail se zobrazuje jako nepřihlášený.
 */
export function headerAccount(user: HeaderUserInput | null | undefined): HeaderAccount | null {
  const email = user?.email?.trim();
  if (!email || !user?.email_confirmed_at) return null;
  const raw = user.user_metadata?.name;
  const name = typeof raw === "string" && raw.trim() ? raw.trim() : null;
  const initial = Array.from(name ?? email)[0]?.toLocaleUpperCase("cs-CZ") ?? "?";
  return { name, email, initial };
}
