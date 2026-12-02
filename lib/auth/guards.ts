import "server-only";
import { headers } from "next/headers";
import { forbidden, notFound, redirect } from "next/navigation";
import { loginUrl } from "./redirect";
import { customerLoginUrl } from "@/lib/customers/paths";
import { getAuthRepo, type AuthRepo } from "./repo";
import { getAuthSession, getCustomerSession, getSessionUser } from "./session";
import type { CustomerUser, EffectiveRole, OrgRef, OrgRole, SessionUser } from "./types";

/** Hlavička, kterou nastavuje proxy.ts (cesta + query) pro `next` v přesměrování na login. */
export const PATHNAME_HEADER = "x-pathname";

export type GuardDeps = {
  getRepo: () => AuthRepo;
  getSessionUser: () => Promise<SessionUser | null>;
  getAuthSession: () => Promise<SessionUser | null>;
  /** Auth identita s potvrzeným e-mailem (bez kontroly `users`). */
  getCustomerSession: () => Promise<SessionUser | null>;
  getCurrentPath: () => Promise<string | null>;
};

const STAFF_ROLES: readonly OrgRole[] = ["owner", "staff"];

/**
 * Guardy pro server actions, stránky a layouty.
 * - nepřihlášený (nebo účet bez řádku v `users`) → redirect na /login?next=…
 * - přihlášený ne-člen organizace → notFound() (404, neprozrazuje existenci organizací)
 * - člen se špatnou rolí → forbidden() (403)
 * - platform admin projde všemi guardy
 */
export function createGuards(deps: GuardDeps) {
  async function requireAuthenticated(): Promise<SessionUser> {
    const user = await deps.getSessionUser();
    if (!user) redirect(loginUrl(await deps.getCurrentPath()));
    return user;
  }

  /**
   * Přihlášená Supabase session BEZ požadavku na řádek v `users` (jen pro přijetí pozvánky).
   * Nedává žádný přístup do administrace; ta dál vyžaduje `requireAuthenticated` a výše.
   */
  async function requireAuthSession(): Promise<SessionUser> {
    const user = await deps.getAuthSession();
    if (!user) redirect(loginUrl(await deps.getCurrentPath()));
    return user;
  }

  async function requirePlatformAdmin(): Promise<SessionUser> {
    const user = await requireAuthenticated();
    if (!(await deps.getRepo().isPlatformAdmin(user.id))) forbidden();
    return user;
  }

  /** Přihlášený platform admin nebo člen aspoň jedné organizace (libovolná role). */
  async function requireAnyMembership(): Promise<SessionUser> {
    const user = await requireAuthenticated();
    const repo = deps.getRepo();
    if (await repo.isPlatformAdmin(user.id)) return user;
    if ((await repo.listMemberships(user.id)).length === 0) forbidden();
    return user;
  }

  async function requireOrgRole(
    orgId: string,
    roles: readonly OrgRole[],
  ): Promise<{ user: SessionUser; orgId: string; role: EffectiveRole }> {
    const user = await requireAuthenticated();
    const repo = deps.getRepo();
    if (await repo.isPlatformAdmin(user.id)) return { user, orgId, role: "platform_admin" };
    const membership = await repo.getMembership(user.id, orgId);
    if (!membership) notFound();
    if (!roles.includes(membership.role)) forbidden();
    return { user, orgId, role: membership.role };
  }

  async function requireOrgRoleBySlug(
    slug: string,
    roles: readonly OrgRole[],
  ): Promise<{ user: SessionUser; org: OrgRef; role: EffectiveRole }> {
    const user = await requireAuthenticated();
    const repo = deps.getRepo();
    const org = await repo.getOrgBySlug(slug);
    if (!org) notFound();
    if (await repo.isPlatformAdmin(user.id)) return { user, org, role: "platform_admin" };
    const membership = await repo.getMembership(user.id, org.id);
    if (!membership) notFound();
    if (!roles.includes(membership.role)) forbidden();
    return { user, org, role: membership.role };
  }

  /** Door (člen org akce s rolí door + přiřazení k akci), owner/staff organizace akce, nebo platform admin. */
  async function requireDoor(
    eventId: string,
  ): Promise<{ user: SessionUser; organizationId: string; role: EffectiveRole }> {
    const user = await requireAuthenticated();
    const repo = deps.getRepo();
    const eventOrg = await repo.getEventOrg(eventId);
    if (!eventOrg) notFound();
    const organizationId = eventOrg.organizationId;
    if (await repo.isPlatformAdmin(user.id)) {
      return { user, organizationId, role: "platform_admin" };
    }
    const membership = await repo.getMembership(user.id, organizationId);
    if (membership && STAFF_ROLES.includes(membership.role)) {
      return { user, organizationId, role: membership.role };
    }
    // Přiřazení k akci samo nestačí: door musí být i platným členem (role door) organizace akce.
    if (!membership) notFound();
    if (membership.role === "door" && (await repo.isDoorForEvent(user.id, eventId))) {
      return { user, organizationId, role: "door" };
    }
    forbidden();
  }

  /**
   * Zákaznický účet: potvrzený e-mail + řádek `customers` pro `sub`, jinak redirect na
   * /ucet/prihlaseni?next=… . Nedává žádný admin přístup; `users` ani role se nekontrolují.
   */
  async function requireCustomer(): Promise<CustomerUser> {
    const session = await deps.getCustomerSession();
    if (!session) redirect(customerLoginUrl(await deps.getCurrentPath()));
    const customer = await deps.getRepo().findCustomer(session.id);
    if (!customer) redirect(customerLoginUrl(await deps.getCurrentPath()));
    return {
      id: session.id,
      email: session.email,
      customerId: customer.id,
      name: customer.name,
    };
  }

  /**
   * Jako `requireCustomer`, ale bez redirectu: `null`, když není potvrzená session nebo řádek
   * `customers`. Jen pro zobrazení stavu v hlavičce (`/ucet/stav`); nic nepovoluje.
   */
  async function requireCustomerOrNull(): Promise<CustomerUser | null> {
    const session = await deps.getCustomerSession();
    if (!session) return null;
    const customer = await deps.getRepo().findCustomer(session.id);
    if (!customer) return null;
    return {
      id: session.id,
      email: session.email,
      customerId: customer.id,
      name: customer.name,
    };
  }

  /**
   * Jakákoli přihlášená session (zákazník i člen týmu bez `customers`), jinak redirect na
   * přihlášení zákazníka. Jen pro odhlášení ze storefrontu; nedává přístup k žádným datům.
   */
  async function requireCustomerSession(): Promise<SessionUser> {
    const user = await deps.getAuthSession();
    if (!user) redirect(customerLoginUrl(await deps.getCurrentPath()));
    return user;
  }

  return {
    requireAuthenticated,
    requireAuthSession,
    requirePlatformAdmin,
    requireAnyMembership,
    requireOrgRole,
    requireOrgRoleBySlug,
    requireDoor,
    requireCustomer,
    requireCustomerOrNull,
    requireCustomerSession,
  };
}

export type Guards = ReturnType<typeof createGuards>;

async function currentPath(): Promise<string | null> {
  try {
    return (await headers()).get(PATHNAME_HEADER);
  } catch {
    return null; // mimo kontext požadavku
  }
}

const guards = createGuards({
  getRepo: getAuthRepo,
  getSessionUser,
  getAuthSession,
  getCustomerSession,
  getCurrentPath: currentPath,
});

export const requireAuthenticated = guards.requireAuthenticated;
export const requireAuthSession = guards.requireAuthSession;
export const requirePlatformAdmin = guards.requirePlatformAdmin;
export const requireAnyMembership = guards.requireAnyMembership;
export const requireOrgRole = guards.requireOrgRole;
export const requireOrgRoleBySlug = guards.requireOrgRoleBySlug;
export const requireDoor = guards.requireDoor;
export const requireCustomer = guards.requireCustomer;
export const requireCustomerOrNull = guards.requireCustomerOrNull;
export const requireCustomerSession = guards.requireCustomerSession;
