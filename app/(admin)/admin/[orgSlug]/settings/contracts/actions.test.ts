import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthRepo } from "@/lib/auth/repo";
import type { MembershipRef, OrgRole } from "@/lib/auth/types";

/** acceptContractsAction přes skutečné `createGuards`: staff → 403, ne-člen → 404, owner projde, platform admin bez členství → 403. */

const m = vi.hoisted(() => ({
  sessionId: null as string | null,
  transaction: vi.fn(),
  acceptContracts: vi.fn(),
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
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ transaction: m.transaction }) }));
vi.mock("@/lib/contracts/acceptances", () => ({ acceptContracts: m.acceptContracts }));
vi.mock("@/lib/contracts/documents", () => ({
  loadCurrentContracts: () => [
    { document: "framework", versionLabel: "1", textSha256: "a".repeat(64) },
    { document: "dpa", versionLabel: "1", textSha256: "b".repeat(64) },
  ],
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

import { acceptContractsAction } from "./actions";

const form = (over: Record<string, string | null> = {}) => {
  const f = new FormData();
  const values: Record<string, string | null> = {
    accept: "on",
    frameworkSha256: "a".repeat(64),
    dpaSha256: "b".repeat(64),
    ...over,
  };
  for (const [k, v] of Object.entries(values)) if (v !== null) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn("tx"));
  m.acceptContracts.mockResolvedValue({ ok: true, inserted: 2 });
});

describe.each([
  ["staff", "FORBIDDEN"],
  ["admin", "FORBIDDEN"],
  ["door", "FORBIDDEN"],
  ["cizi", "NOT_FOUND"],
])("acceptContractsAction: %s neprojde", (user, error) => {
  it("nic nezapíše", async () => {
    m.sessionId = user;
    await expect(acceptContractsAction(ORG.slug, {}, form())).rejects.toThrow(error);
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.acceptContracts).not.toHaveBeenCalled();
  });
});

describe.each(["owner"])("acceptContractsAction: %s", (user) => {
  beforeEach(() => {
    m.sessionId = user;
  });
  it("projde; org a uživatel z guardu, hashe z formuláře", async () => {
    expect(await acceptContractsAction(ORG.slug, {}, form({ orgId: "jina-org" }))).toMatchObject({ ok: true });
    expect(m.acceptContracts).toHaveBeenCalledWith(
      "tx",
      expect.objectContaining({
        orgId: ORG.id,
        userId: user,
        confirmed: { framework: "a".repeat(64), dpa: "b".repeat(64) },
      }),
    );
  });
  it("bez zaškrtnutého souhlasu → chyba, nic se nezapíše", async () => {
    expect(await acceptContractsAction(ORG.slug, {}, form({ accept: null }))).toEqual({
      error: "Pro přijetí zaškrtněte souhlas se smlouvami.",
    });
    expect(m.transaction).not.toHaveBeenCalled();
  });
  it("neplatný hash → chyba změny verze", async () => {
    expect((await acceptContractsAction(ORG.slug, {}, form({ dpaSha256: "x" }))).error).toMatch(/změnil/);
    expect(m.transaction).not.toHaveBeenCalled();
  });
});
