import { customerLoginUrl } from "@/lib/customers/paths";
import { loginUrl } from "./redirect";

// Pozor: proxy NENÍ bezpečnostní hranice (role a řádky users/customers hlídají guardy).
const TEAM_PREFIXES = ["/admin", "/scan"] as const;
const CUSTOMER_PREFIX = "/ucet";
/** Veřejné podcesty zákaznického účtu (před přihlášením). Vše ostatní pod /ucet vyžaduje session. */
const CUSTOMER_PUBLIC = [
  "/ucet/prihlaseni",
  "/ucet/registrace",
  "/ucet/zapomenute-heslo",
  "/ucet/potvrzeni",
] as const;

const under = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

/** Kam přesměrovat nepřihlášeného, nebo null (pustit dál). */
export function unauthenticatedRedirect(pathname: string, search: string): string | null {
  if (TEAM_PREFIXES.some((p) => under(pathname, p))) return loginUrl(`${pathname}${search}`);
  if (under(pathname, CUSTOMER_PREFIX) && !CUSTOMER_PUBLIC.some((p) => under(pathname, p))) {
    return customerLoginUrl(`${pathname}${search}`);
  }
  return null;
}
