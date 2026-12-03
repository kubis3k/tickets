import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthRepo } from "@/lib/auth/repo";
import type { MembershipRef, OrgRole } from "@/lib/auth/types";

/**
 * Chování guardu (ne jen mock) pro Platby: akce i refresh route jedou přes skutečné
 * `createGuards` nad falešným repozitářem. staff → 403, ne-člen → 404, owner a platform admin projdou.
 */

const m = vi.hoisted(() => ({
  sessionId: null as string | null,
  ensureConnectedAccount: vi.fn(),
  createOnboardingLink: vi.fn(),
  syncAccountStatus: vi.fn(),
  getOrganization: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  forbidden: () => {
    throw new Error("FORBIDDEN");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/config/env.client", () => ({
  getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://app.test" }),
}));
vi.mock("@/lib/orgs/organizations", () => ({ getOrganization: m.getOrganization }));
vi.mock("@/lib/payments/stripe", () => ({ createStripeGateway: () => ({}) }));
vi.mock("@/lib/payments/connect", () => ({
  ensureConnectedAccount: m.ensureConnectedAccount,
  createOnboardingLink: m.createOnboardingLink,
  syncAccountStatus: m.syncAccountStatus,
}));

const ORG = { id: "org-a", slug: "a", name: "A" };
const roles: Record<string, OrgRole> = { owner: "owner", staff: "staff", door: "door" };

vi.mock("@/lib/auth/guards", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/guards")>("@/lib/auth/guards");
  const repo: AuthRepo = {
    findAppUser: async (id) => ({ id, email: `${id}@x.cz` }),
    isPlatformAdmin: async (id) => id === "admin",
    getMembership: async (userId, orgId) => {
      const role = roles[userId];
      return orgId === ORG.id && role ? { role } : null;
    },
    getOrgBySlug: async (slug) => (slug === ORG.slug ? ORG : null),
    listMemberships: async (userId): Promise<MembershipRef[]> => {
      const role = roles[userId];
      return role ? [{ ...ORG, role }] : [];
    },
    isDoorForEvent: async () => false,
    getEventOrg: async () => null,
    findCustomer: async () => null,
  };
  const session = async () => (m.sessionId ? { id: m.sessionId, email: `${m.sessionId}@x.cz` } : null);
  const g = actual.createGuards({
    getRepo: () => repo,
    getSessionUser: session,
    getAuthSession: session,
    getCustomerSession: async () => null,
    getCurrentPath: async () => null,
  });
  return { requireOrgRoleBySlug: g.requireOrgRoleBySlug };
});

import { refreshStripeStatusAction, startOnboardingAction } from "./actions";
import { GET as refreshGET } from "./refresh/route";

const callRefresh = () =>
  refreshGET(new Request("https://app.test/x") as never, { params: Promise.resolve({ orgSlug: ORG.slug }) });

const untouched = (): void => {
  expect(m.ensureConnectedAccount).not.toHaveBeenCalled();
  expect(m.createOnboardingLink).not.toHaveBeenCalled();
  expect(m.syncAccountStatus).not.toHaveBeenCalled();
  expect(m.getOrganization).not.toHaveBeenCalled();
  expect(m.revalidatePath).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  m.ensureConnectedAccount.mockResolvedValue({ accountId: "acct_1", created: true });
  m.createOnboardingLink.mockResolvedValue("https://connect.stripe.test/setup/acct_1");
  m.syncAccountStatus.mockResolvedValue({ ok: true, changed: false, stale: false, state: "pending" });
  m.getOrganization.mockResolvedValue({ id: ORG.id, stripeAccountId: "acct_1" });
});

describe.each([
  ["staff", "FORBIDDEN"],
  ["door", "FORBIDDEN"],
  ["cizi", "NOT_FOUND"],
])("Platby: %s neprojde", (user, error) => {
  beforeEach(() => {
    m.sessionId = user;
  });
  it("startOnboardingAction", async () => {
    await expect(startOnboardingAction(ORG.slug)).rejects.toThrow(error);
    untouched();
  });
  it("refreshStripeStatusAction", async () => {
    await expect(refreshStripeStatusAction(ORG.slug)).rejects.toThrow(error);
    untouched();
  });
  it("GET refresh", async () => {
    await expect(callRefresh()).rejects.toThrow(error);
    untouched();
  });
});

describe("Platby: nepřihlášený → login", () => {
  it("všechny vstupy přesměrují na /login a nic nevolají", async () => {
    m.sessionId = null;
    await expect(startOnboardingAction(ORG.slug)).rejects.toThrow(/REDIRECT:\/login/);
    await expect(refreshStripeStatusAction(ORG.slug)).rejects.toThrow(/REDIRECT:\/login/);
    await expect(callRefresh()).rejects.toThrow(/REDIRECT:\/login/);
    untouched();
  });
});

describe.each(["owner", "admin"])("Platby: %s projde", (user) => {
  beforeEach(() => {
    m.sessionId = user;
  });
  it("startOnboardingAction → účet z org guardu a redirect na Stripe", async () => {
    await expect(startOnboardingAction(ORG.slug)).rejects.toThrow("REDIRECT:https://connect.stripe.test/setup/acct_1");
    expect(m.ensureConnectedAccount).toHaveBeenCalledWith(expect.anything(), expect.anything(), ORG.id, user);
  });
  it("refreshStripeStatusAction → sync pro org z guardu", async () => {
    expect(await refreshStripeStatusAction(ORG.slug)).toMatchObject({ ok: true });
    expect(m.syncAccountStatus).toHaveBeenCalledWith(expect.anything(), expect.anything(), ORG.id, user);
  });
  it("GET refresh → 303 na nový Account Link", async () => {
    const res = await callRefresh();
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://connect.stripe.test/setup/acct_1");
    expect(m.getOrganization).toHaveBeenCalledWith(expect.anything(), ORG.id);
  });
});
