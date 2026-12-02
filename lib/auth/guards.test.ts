import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { createGuards } from "./guards";
import type { AuthRepo } from "./repo";
import type { MembershipRef, OrgRole, SessionUser } from "./types";

const ORG_A = { id: "org-a", slug: "a", name: "A" };
const ORG_B = { id: "org-b", slug: "b", name: "B" };
const EVENT_A = "event-a";
const EVENT_B = "event-b";

type World = {
  users: Record<string, string>; // id → email (řádky v `users`)
  admins: string[];
  memberships: { userId: string; orgId: string; role: OrgRole }[];
  doors: { userId: string; eventId: string }[];
};

const world: World = {
  users: {
    admin: "admin@x.cz",
    ownerA: "oa@x.cz",
    staffA: "sa@x.cz",
    doorA: "da@x.cz",
    doorFree: "df@x.cz",
    doorGhost: "dg@x.cz",
    ownerB: "ob@x.cz",
    loner: "l@x.cz",
  },
  admins: ["admin"],
  memberships: [
    { userId: "ownerA", orgId: "org-a", role: "owner" },
    { userId: "staffA", orgId: "org-a", role: "staff" },
    { userId: "doorA", orgId: "org-a", role: "door" },
    { userId: "doorFree", orgId: "org-a", role: "door" },
    { userId: "ownerB", orgId: "org-b", role: "owner" },
  ],
  // doorGhost má přiřazení bez členství (nesmí projít)
  doors: [
    { userId: "doorA", eventId: EVENT_A },
    { userId: "doorGhost", eventId: EVENT_A },
  ],
};

const repo: AuthRepo = {
  findAppUser: async (id) => {
    const email = world.users[id];
    return email ? { id, email } : null;
  },
  isPlatformAdmin: async (id) => world.admins.includes(id),
  getMembership: async (userId, orgId) => {
    const m = world.memberships.find((x) => x.userId === userId && x.orgId === orgId);
    return m ? { role: m.role } : null;
  },
  getOrgBySlug: async (slug) => [ORG_A, ORG_B].find((o) => o.slug === slug) ?? null,
  listMemberships: async (userId): Promise<MembershipRef[]> =>
    world.memberships
      .filter((m) => m.userId === userId)
      .map((m) => ({ ...[ORG_A, ORG_B].find((o) => o.id === m.orgId)!, role: m.role })),
  isDoorForEvent: async (userId, eventId) =>
    world.doors.some((d) => d.userId === userId && d.eventId === eventId),
  getEventOrg: async (eventId) =>
    eventId === EVENT_A
      ? { organizationId: "org-a" }
      : eventId === EVENT_B
        ? { organizationId: "org-b" }
        : null,
  findCustomer: async (authUserId) => {
    const c = customerRows[authUserId];
    return c ? { id: c, email: `${authUserId}@x.cz`, name: "Zákazník" } : null;
  },
};

/** auth id → customers.id (řádky `customers`). `ownerA` je zároveň zákazník. */
const customerRows: Record<string, string> = { cust: "c-1", ownerA: "c-2" };
/** Auth identity: id → potvrzený e-mail? (getCustomerSession vrací jen potvrzené) */
const authIdentities: Record<string, boolean> = {
  cust: true,
  custUnconfirmed: false,
  ownerA: true,
  staffA: true,
};
let customerSessionId: string | null = null;

let sessionId: string | null = null;
let path: string | null = null;
let authOnly: SessionUser | null = null;

const guards = createGuards({
  getRepo: () => repo,
  getSessionUser: async (): Promise<SessionUser | null> => {
    if (!sessionId) return null;
    const row = await repo.findAppUser(sessionId);
    return row ?? null;
  },
  getAuthSession: async (): Promise<SessionUser | null> =>
    authOnly ? { id: authOnly.id, email: authOnly.email } : null,
  getCustomerSession: async (): Promise<SessionUser | null> => {
    if (!customerSessionId || !authIdentities[customerSessionId]) return null;
    return { id: customerSessionId, email: `${customerSessionId}@x.cz` };
  },
  getCurrentPath: async () => path,
});

const as = (id: string | null) => {
  sessionId = id;
};

beforeEach(() => {
  customerSessionId = null;
  sessionId = null;
  path = null;
  authOnly = null;
});

describe("requireAuthenticated", () => {
  it("anonym → redirect na /login", async () => {
    await expect(guards.requireAuthenticated()).rejects.toThrow("REDIRECT:/login");
  });
  it("anonym → redirect s next z aktuální cesty", async () => {
    path = "/admin/acme?x=1";
    await expect(guards.requireAuthenticated()).rejects.toThrow(
      "REDIRECT:/login?next=%2Fadmin%2Facme%3Fx%3D1",
    );
  });
  it("podvržená cesta (open redirect) se do next nedostane", async () => {
    path = "//evil.com";
    await expect(guards.requireAuthenticated()).rejects.toThrow(/^REDIRECT:\/login$/);
  });
  it("auth účet bez řádku v users → redirect", async () => {
    as("ghost");
    await expect(guards.requireAuthenticated()).rejects.toThrow("REDIRECT:/login");
  });
  it("uživatel s řádkem projde", async () => {
    as("loner");
    await expect(guards.requireAuthenticated()).resolves.toMatchObject({ id: "loner" });
  });
});

describe("requireAuthSession", () => {
  it("anonym → redirect na /login", async () => {
    path = "/invite/abc";
    await expect(guards.requireAuthSession()).rejects.toThrow(
      "REDIRECT:/login?next=%2Finvite%2Fabc",
    );
  });
  it("session bez řádku v users projde (jen identita, žádná role)", async () => {
    authOnly = { id: "ghost", email: "g@x.cz" };
    await expect(guards.requireAuthSession()).resolves.toEqual({ id: "ghost", email: "g@x.cz" });
    // a přesto neprojde guardem administrace
    as("ghost");
    await expect(guards.requireAuthenticated()).rejects.toThrow("REDIRECT:");
  });
});

describe("requirePlatformAdmin", () => {
  it("admin projde", async () => {
    as("admin");
    await expect(guards.requirePlatformAdmin()).resolves.toMatchObject({ id: "admin" });
  });
  it("owner → forbidden, anonym → redirect", async () => {
    as("ownerA");
    await expect(guards.requirePlatformAdmin()).rejects.toThrow("FORBIDDEN");
    as(null);
    await expect(guards.requirePlatformAdmin()).rejects.toThrow("REDIRECT:");
  });
});

describe("requireOrgRole / requireOrgRoleBySlug", () => {
  it("anonym → redirect", async () => {
    await expect(guards.requireOrgRole("org-a", ["owner"])).rejects.toThrow("REDIRECT:");
    await expect(guards.requireOrgRoleBySlug("a", ["owner"])).rejects.toThrow("REDIRECT:");
  });
  it("účet bez users řádku → odmítnut", async () => {
    as("ghost");
    await expect(guards.requireOrgRole("org-a", ["owner"])).rejects.toThrow("REDIRECT:");
  });
  it("platform admin projde všude", async () => {
    as("admin");
    await expect(guards.requireOrgRole("org-a", ["owner"])).resolves.toMatchObject({
      role: "platform_admin",
    });
    await expect(guards.requireOrgRoleBySlug("b", ["owner"])).resolves.toMatchObject({
      org: ORG_B,
      role: "platform_admin",
    });
    await expect(guards.requireDoor(EVENT_B)).resolves.toMatchObject({ role: "platform_admin" });
  });
  it("ownerA na org A owner-only OK", async () => {
    as("ownerA");
    await expect(guards.requireOrgRole("org-a", ["owner"])).resolves.toMatchObject({
      role: "owner",
    });
    await expect(guards.requireOrgRoleBySlug("a", ["owner"])).resolves.toMatchObject({
      org: ORG_A,
      role: "owner",
    });
  });
  it("staffA na owner-only → forbidden; na owner+staff OK", async () => {
    as("staffA");
    await expect(guards.requireOrgRole("org-a", ["owner"])).rejects.toThrow("FORBIDDEN");
    await expect(guards.requireOrgRoleBySlug("a", ["owner"])).rejects.toThrow("FORBIDDEN");
    await expect(guards.requireOrgRole("org-a", ["owner", "staff"])).resolves.toBeDefined();
  });
  it("ownerB na org A → notFound", async () => {
    as("ownerB");
    await expect(guards.requireOrgRole("org-a", ["owner", "staff", "door"])).rejects.toThrow(
      "NOT_FOUND",
    );
    await expect(guards.requireOrgRoleBySlug("a", ["owner"])).rejects.toThrow("NOT_FOUND");
  });
  it("neexistující slug → notFound", async () => {
    as("ownerA");
    await expect(guards.requireOrgRoleBySlug("zzz", ["owner"])).rejects.toThrow("NOT_FOUND");
  });
  it("org admin: door na /admin/[slug] (owner+staff) → forbidden", async () => {
    as("doorA");
    await expect(guards.requireOrgRoleBySlug("a", ["owner", "staff"])).rejects.toThrow("FORBIDDEN");
  });
  it("org admin: staff projde layoutem, na settings/members (owner) → forbidden", async () => {
    as("staffA");
    await expect(guards.requireOrgRoleBySlug("a", ["owner", "staff"])).resolves.toMatchObject({
      org: ORG_A,
      role: "staff",
    });
    await expect(guards.requireOrgRoleBySlug("a", ["owner"])).rejects.toThrow("FORBIDDEN");
  });
  it("org admin: člen jen org B na /admin/a → notFound i pro owner+staff", async () => {
    as("ownerB");
    await expect(guards.requireOrgRoleBySlug("a", ["owner", "staff"])).rejects.toThrow("NOT_FOUND");
  });
});

describe("requireDoor", () => {
  it("anonym → redirect", async () => {
    await expect(guards.requireDoor(EVENT_A)).rejects.toThrow("REDIRECT:");
  });
  it("door bez přiřazení (člen org) → forbidden", async () => {
    as("doorFree");
    await expect(guards.requireDoor(EVENT_A)).rejects.toThrow("FORBIDDEN");
  });
  it("přiřazení k akci bez členství v organizaci → notFound", async () => {
    as("doorGhost");
    await expect(guards.requireDoor(EVENT_A)).rejects.toThrow("NOT_FOUND");
  });
  it("členství door bez přiřazení k akci → odmítnuto", async () => {
    as("doorFree");
    await expect(guards.requireDoor(EVENT_A)).rejects.toThrow("FORBIDDEN");
  });
  it("door s přiřazením OK", async () => {
    as("doorA");
    await expect(guards.requireDoor(EVENT_A)).resolves.toMatchObject({ role: "door" });
  });
  it("door přiřazený k akci A nemá přístup k akci B (jiná org) → notFound", async () => {
    as("doorA");
    await expect(guards.requireDoor(EVENT_B)).rejects.toThrow("NOT_FOUND");
  });
  it("owner a staff org akce OK", async () => {
    as("ownerA");
    await expect(guards.requireDoor(EVENT_A)).resolves.toMatchObject({ role: "owner" });
    as("staffA");
    await expect(guards.requireDoor(EVENT_A)).resolves.toMatchObject({ role: "staff" });
  });
  it("owner cizí org → notFound", async () => {
    as("ownerB");
    await expect(guards.requireDoor(EVENT_A)).rejects.toThrow("NOT_FOUND");
  });
  it("neexistující akce → notFound", async () => {
    as("ownerA");
    await expect(guards.requireDoor("nope")).rejects.toThrow("NOT_FOUND");
  });
});

describe("requireAnyMembership", () => {
  it("člen i platform admin projdou, uživatel bez organizace → forbidden", async () => {
    as("doorA");
    await expect(guards.requireAnyMembership()).resolves.toBeDefined();
    as("admin");
    await expect(guards.requireAnyMembership()).resolves.toBeDefined();
    as("loner");
    await expect(guards.requireAnyMembership()).rejects.toThrow("FORBIDDEN");
    as(null);
    await expect(guards.requireAnyMembership()).rejects.toThrow("REDIRECT:");
  });
});

describe("requireCustomer", () => {
  const asCustomer = (id: string | null) => {
    customerSessionId = id;
    sessionId = id;
  };

  it("anonym → redirect na /ucet/prihlaseni s next jen do /ucet*", async () => {
    path = "/ucet/nove-heslo";
    await expect(guards.requireCustomer()).rejects.toThrow(
      "REDIRECT:/ucet/prihlaseni?next=%2Fucet%2Fnove-heslo",
    );
    path = "/ucet";
    await expect(guards.requireCustomer()).rejects.toThrow(/^REDIRECT:\/ucet\/prihlaseni$/);
    path = "/admin/a";
    await expect(guards.requireCustomer()).rejects.toThrow(/^REDIRECT:\/ucet\/prihlaseni$/);
  });

  it("zákazník s potvrzeným e-mailem a řádkem customers projde", async () => {
    asCustomer("cust");
    await expect(guards.requireCustomer()).resolves.toEqual({
      id: "cust",
      email: "cust@x.cz",
      customerId: "c-1",
      name: "Zákazník",
    });
  });

  it("nepotvrzený e-mail neprojde", async () => {
    customerRows.custUnconfirmed = "c-3";
    asCustomer("custUnconfirmed");
    await expect(guards.requireCustomer()).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
    delete customerRows.custUnconfirmed;
  });

  it("člen týmu bez řádku customers neprojde requireCustomer", async () => {
    asCustomer("staffA");
    await expect(guards.requireCustomer()).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
  });

  it("člen týmu se zákaznickým účtem projde oběma guardy (stejná identita)", async () => {
    asCustomer("ownerA");
    await expect(guards.requireCustomer()).resolves.toMatchObject({ customerId: "c-2" });
    await expect(guards.requireOrgRole("org-a", ["owner"])).resolves.toMatchObject({
      role: "owner",
    });
  });

  it("zákazník bez řádku v users neprojde žádným týmovým guardem", async () => {
    asCustomer("cust");
    await expect(guards.requireAuthenticated()).rejects.toThrow("REDIRECT:/login");
    await expect(guards.requireAnyMembership()).rejects.toThrow("REDIRECT:/login");
    await expect(guards.requirePlatformAdmin()).rejects.toThrow("REDIRECT:/login");
    await expect(guards.requireOrgRole("org-a", ["owner", "staff", "door"])).rejects.toThrow(
      "REDIRECT:/login",
    );
    await expect(guards.requireDoor(EVENT_A)).rejects.toThrow("REDIRECT:/login");
  });
});

describe("requireCustomerOrNull", () => {
  it("anonym → null (bez redirectu)", async () => {
    await expect(guards.requireCustomerOrNull()).resolves.toBeNull();
  });
  it("nepotvrzený e-mail → null", async () => {
    customerSessionId = "custUnconfirmed";
    await expect(guards.requireCustomerOrNull()).resolves.toBeNull();
  });
  it("člen týmu bez řádku customers → null", async () => {
    customerSessionId = "staffA";
    await expect(guards.requireCustomerOrNull()).resolves.toBeNull();
  });
  it("zákazník → profil", async () => {
    customerSessionId = "cust";
    await expect(guards.requireCustomerOrNull()).resolves.toMatchObject({
      customerId: "c-1",
      email: "cust@x.cz",
      name: "Zákazník",
    });
  });
});

describe("requireCustomerSession", () => {
  it("anonym → /ucet/prihlaseni", async () => {
    await expect(guards.requireCustomerSession()).rejects.toThrow("REDIRECT:/ucet/prihlaseni");
  });
  it("jakákoli session projde (i člen týmu bez customers)", async () => {
    authOnly = { id: "staffA", email: "sa@x.cz" };
    await expect(guards.requireCustomerSession()).resolves.toEqual({
      id: "staffA",
      email: "sa@x.cz",
    });
  });
});
