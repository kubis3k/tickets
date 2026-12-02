import { CUSTOMER_HOME, customerNextSchema } from "@/lib/validation/customer-auth";

export const CUSTOMER_LOGIN = "/ucet/prihlaseni";
export const CUSTOMER_REGISTER = "/ucet/registrace";
export const CUSTOMER_FORGOT = "/ucet/zapomenute-heslo";
export const CUSTOMER_CONFIRM = "/ucet/potvrzeni";
export const CUSTOMER_NEW_PASSWORD = "/ucet/nove-heslo";

/** Přihlášení zákazníka s návratem jen do `/ucet*` (domovská stránka účtu se do next nedává). */
export function customerLoginUrl(next?: string | null): string {
  const parsed = customerNextSchema.safeParse(next);
  if (!parsed.success || parsed.data === CUSTOMER_HOME) return CUSTOMER_LOGIN;
  return `${CUSTOMER_LOGIN}?next=${encodeURIComponent(parsed.data)}`;
}
