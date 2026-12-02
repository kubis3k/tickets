export type HeaderAccount = { name: string | null; email: string; initial: string };

/** Odpověď `GET /ucet/stav`: nic víc než jméno a e-mail zákazníka. */
export type CustomerStatePayload = { account: { name: string | null; email: string } | null };

/** Serverová strana: z profilu zákazníka vybere jen to, co smí do odpovědi. */
export function customerStatePayload(
  customer: { name: string | null; email: string } | null,
): CustomerStatePayload {
  if (!customer) return { account: null };
  return { account: { name: customer.name, email: customer.email } };
}

/**
 * Klientská strana: bezpečně převede JSON z `/ucet/stav` na stav hlavičky. Cokoli
 * neočekávaného = `null` (zobrazí se „Přihlásit"). Není to autorizace: /ucet hlídá `requireCustomer`.
 */
export function headerAccountFromState(payload: unknown): HeaderAccount | null {
  if (typeof payload !== "object" || payload === null) return null;
  const account = (payload as { account?: unknown }).account;
  if (typeof account !== "object" || account === null) return null;
  const { name: rawName, email: rawEmail } = account as { name?: unknown; email?: unknown };
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  if (!email) return null;
  const name = typeof rawName === "string" && rawName.trim() ? rawName.trim() : null;
  const initial = Array.from(name ?? email)[0]?.toLocaleUpperCase("cs-CZ") ?? "?";
  return { name, email, initial };
}

/** Načte stav účtu z `/ucet/stav`; chyba sítě / HTTP = `null`. */
export async function fetchHeaderAccount(
  fetchFn: typeof fetch = fetch,
): Promise<HeaderAccount | null> {
  try {
    const res = await fetchFn("/ucet/stav", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return null;
    return headerAccountFromState(await res.json());
  } catch {
    return null;
  }
}
