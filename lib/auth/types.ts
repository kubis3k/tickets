import type { orgRole } from "@/lib/db/schema/enums";

export type OrgRole = (typeof orgRole.enumValues)[number];
export type EffectiveRole = OrgRole | "platform_admin";

export type SessionUser = { readonly id: string; readonly email: string };
/** Přihlášený zákazník: auth identita s potvrzeným e-mailem + řádek `customers`. */
export type CustomerUser = {
  readonly id: string;
  readonly email: string;
  readonly customerId: string;
  readonly name: string | null;
};
export type OrgRef = { readonly id: string; readonly slug: string; readonly name: string };
export type MembershipRef = OrgRef & { readonly role: OrgRole };
