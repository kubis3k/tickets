import type { SupabaseClient } from "@supabase/supabase-js";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { customers } from "@/lib/db/schema";
import { createTestDb } from "@/test/db/pglite";
import {
  createCustomerAuthService,
  createSupabaseCustomerAdmin,
  type AuthAccountUser,
  type CustomerAdminAuth,
  type CustomerMailer,
  type CustomerSessionAuth,
} from "./auth-service";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.client.close();
});

const APP = "https://app.example.test/";
let n = 0;
const email = () => `u${++n}-${crypto.randomUUID().slice(0, 8)}@x.cz`;
const ip = () => `10.0.${n}.${Math.floor(Math.random() * 250)}-${crypto.randomUUID()}`;

async function authUser(mail: string, confirmed: boolean, ageDays = 0): Promise<string> {
  const id = crypto.randomUUID();
  await t.db.execute(
    sql`INSERT INTO auth.users (id, email, email_confirmed_at, created_at) VALUES (${id}, ${mail}, ${confirmed ? sql`now()` : null}, ${new Date(Date.parse("2026-12-02T10:00:00Z") - ageDays * 86_400_000).toISOString()}::timestamptz)`,
  );
  return id;
}

function mocks() {
  const admin = {
    createUser: vi.fn<CustomerAdminAuth["createUser"]>(async () => ({
      ok: true as const,
      id: crypto.randomUUID(),
    })),
    updatePendingUser: vi.fn<CustomerAdminAuth["updatePendingUser"]>(async () => true),
    generateLink: vi.fn<CustomerAdminAuth["generateLink"]>(async () => "hashed-token"),
    deleteUser: vi.fn<CustomerAdminAuth["deleteUser"]>(async () => true),
  };
  const session = {
    signInWithPassword: vi.fn<CustomerSessionAuth["signInWithPassword"]>(async () => null),
    verifyOtp: vi.fn<CustomerSessionAuth["verifyOtp"]>(async () => null),
    updatePassword: vi.fn<CustomerSessionAuth["updatePassword"]>(async () => true),
    signOut: vi.fn<CustomerSessionAuth["signOut"]>(async () => {}),
    signOutOthers: vi.fn<CustomerSessionAuth["signOutOthers"]>(async () => {}),
  };
  const mailer = {
    confirm: vi.fn<CustomerMailer["confirm"]>(async () => {}),
    exists: vi.fn<CustomerMailer["exists"]>(async () => {}),
    recovery: vi.fn<CustomerMailer["recovery"]>(async () => {}),
  };
  const service = createCustomerAuthService({
    db: t.db,
    admin,
    session: async () => session,
    mailer,
    appUrl: APP,
    now: () => new Date("2026-12-02T10:00:00Z"),
    random: () => 1,
    randomPassword: () => "RANDOM-SECRET",
  });
  const sentCount = () =>
    mailer.confirm.mock.calls.length +
    mailer.exists.mock.calls.length +
    mailer.recovery.mock.calls.length;
  return { admin, session, mailer, service, sentCount };
}

let m: ReturnType<typeof mocks>;
beforeEach(() => {
  m = mocks();
});

const pw = "heslo-dlouhe-10";

describe("register: stejný výsledek pro všechny stavy e-mailu", () => {
  it("nový e-mail → createUser + signup odkaz v potvrzovacím e-mailu", async () => {
    const mail = email();
    expect(await m.service.register({ email: mail, name: "Jan" }, ip())).toBeUndefined();
    // heslo je náhodné (nikdo ho nezná); zákazník si ho vytvoří až po potvrzení e-mailu
    expect(m.admin.createUser).toHaveBeenCalledWith({
      email: mail,
      password: "RANDOM-SECRET",
      name: "Jan",
      terms: { version: "vop-0.1+privacy-0.1", accepted_at: "2026-12-02T10:00:00.000Z" },
    });
    expect(m.admin.generateLink).toHaveBeenCalledWith({
      type: "signup",
      email: mail,
      password: "RANDOM-SECRET",
    });
    expect(m.mailer.confirm).toHaveBeenCalledWith(
      mail,
      "https://app.example.test/ucet/potvrzeni?token_hash=hashed-token&type=signup",
    );
    expect(m.mailer.exists).not.toHaveBeenCalled();
  });

  it('existující potvrzený zákazník → e-mail „účet existuje", žádný nový účet ani odkaz', async () => {
    const mail = email();
    await authUser(mail, true);
    expect(await m.service.register({ email: mail, name: "Jan" }, ip())).toBeUndefined();
    expect(m.admin.createUser).not.toHaveBeenCalled();
    expect(m.admin.generateLink).not.toHaveBeenCalled();
    expect(m.mailer.exists).toHaveBeenCalledWith(
      mail,
      "https://app.example.test/ucet/prihlaseni",
      "https://app.example.test/ucet/zapomenute-heslo",
    );
  });

  it('člen týmu (řádek users) → stejně jako potvrzený: e-mail „účet existuje"', async () => {
    const mail = email();
    const id = await authUser(mail, true);
    await t.db.execute(sql`INSERT INTO users (id, email) VALUES (${id}, ${mail})`);
    expect(await m.service.register({ email: mail, name: "Jan" }, ip())).toBeUndefined();
    expect(m.admin.createUser).not.toHaveBeenCalled();
    expect(m.admin.updatePendingUser).not.toHaveBeenCalled();
    expect(m.mailer.exists).toHaveBeenCalledTimes(1);
  });

  it("nepotvrzený účet → heslo NEMĚNÍ, jen jméno/souhlas a nový signup odkaz", async () => {
    const mail = email();
    const id = await authUser(mail, false);
    expect(await m.service.register({ email: mail, name: "Eva" }, ip())).toBeUndefined();
    expect(m.admin.createUser).not.toHaveBeenCalled();
    expect(m.admin.updatePendingUser).toHaveBeenCalledWith(id, {
      name: "Eva",
      terms: { version: "vop-0.1+privacy-0.1", accepted_at: "2026-12-02T10:00:00.000Z" },
    });
    expect(m.mailer.confirm).toHaveBeenCalledTimes(1);
  });

  it("předregistrace: útočník ani oběť nikdy nezvolí heslo před potvrzením e-mailu", async () => {
    const mail = email();
    await m.service.register({ email: mail, name: "Útočník" }, ip());
    const id = await authUser(mail, false);
    // vypršení throttle (1 e-mail / 60 s na adresu)
    await t.db.execute(sql`DELETE FROM auth_throttle`);
    await m.service.register({ email: mail, name: "Oběť" }, ip());
    const passwords = [
      ...m.admin.createUser.mock.calls.map(([i]) => i.password),
      ...m.admin.generateLink.mock.calls.map(([i]) => ("password" in i ? i.password : null)),
    ];
    expect(new Set(passwords)).toEqual(new Set(["RANDOM-SECRET"]));
    for (const [, input] of m.admin.updatePendingUser.mock.calls) {
      expect(input).not.toHaveProperty("password");
    }
    expect(m.admin.updatePendingUser).toHaveBeenCalledWith(id, expect.anything());
  });

  it("nepotvrzený účet starší 7 dní bez users/customers → smaže se a založí znovu", async () => {
    const mail = email();
    const stale = await authUser(mail, false, 8);
    await m.service.register({ email: mail, name: "Jan" }, ip());
    // smazáno jedním SQL DELETE (ne admin API)
    expect(m.admin.deleteUser).not.toHaveBeenCalled();
    const left = await t.db.execute(sql`SELECT id FROM auth.users WHERE id = ${stale}`);
    expect(left.rows).toHaveLength(0);
    expect(m.admin.createUser).toHaveBeenCalledTimes(1);
    expect(m.mailer.confirm).toHaveBeenCalledTimes(1);
  });

  it("starý nepotvrzený účet s řádkem customers nebo users se nemaže", async () => {
    for (const table of ["customers", "users"] as const) {
      const mail = email();
      const id = await authUser(mail, false, 30);
      if (table === "users")
        await t.db.execute(sql`INSERT INTO users (id, email) VALUES (${id}, ${mail})`);
      else await t.db.insert(customers).values({ authUserId: id, email: mail });
      await m.service.register({ email: mail, name: "Jan" }, ip());
    }
    expect(m.admin.deleteUser).not.toHaveBeenCalled();
    expect(m.admin.updatePendingUser).toHaveBeenCalledTimes(2);
  });

  it("souběh: createUser hlásí existující e-mail → pokračuje jako existující účet", async () => {
    const mail = email();
    m.admin.createUser.mockImplementationOnce(async () => {
      await authUser(mail, true);
      return { ok: false, exists: true };
    });
    expect(await m.service.register({ email: mail, name: "Jan" }, ip())).toBeUndefined();
    expect(m.mailer.exists).toHaveBeenCalledTimes(1);
    expect(m.mailer.confirm).not.toHaveBeenCalled();
  });

  it("chyba mailu nebo Supabase se nepropíše do odpovědi a neloguje e-mail", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const mail = email();
    m.mailer.confirm.mockRejectedValueOnce(new Error(`smtp ${mail}`));
    expect(await m.service.register({ email: mail, name: "Jan" }, ip())).toBeUndefined();
    expect(spy.mock.calls.flat().join(" ")).not.toContain(mail);
    spy.mockRestore();
  });
});

describe("register/forgot: throttle", () => {
  it("vyčerpaný limit na e-mail (1/60 s) → žádný e-mail, stejná odpověď", async () => {
    const mail = email();
    const addr = ip();
    await m.service.register({ email: mail, name: "Jan" }, addr);
    const second = await m.service.register({ email: mail, name: "Jan" }, addr);
    expect(second).toBeUndefined();
    expect(m.sentCount()).toBe(1);
    expect(await m.service.forgot(mail, addr)).toBeUndefined();
    expect(m.sentCount()).toBe(1);
    expect(m.admin.generateLink).toHaveBeenCalledTimes(1);
  });

  it("limit 20 e-mailů za hodinu z jedné IP", async () => {
    const addr = ip();
    for (let i = 0; i < 22; i++) {
      await m.service.register({ email: email(), name: "Jan" }, addr);
    }
    expect(m.mailer.confirm).toHaveBeenCalledTimes(20);
  });
});

describe("forgot", () => {
  it("neexistující e-mail → nic se nepošle, stejná odpověď", async () => {
    expect(await m.service.forgot(email(), ip())).toBeUndefined();
    expect(m.admin.generateLink).not.toHaveBeenCalled();
    expect(m.sentCount()).toBe(0);
  });

  it("existující účet (i nepotvrzený) → recovery odkaz", async () => {
    for (const confirmed of [true, false]) {
      const mail = email();
      await authUser(mail, confirmed);
      expect(await m.service.forgot(mail, ip())).toBeUndefined();
      expect(m.admin.generateLink).toHaveBeenLastCalledWith({ type: "recovery", email: mail });
      expect(m.mailer.recovery).toHaveBeenLastCalledWith(
        mail,
        "https://app.example.test/ucet/potvrzeni?token_hash=hashed-token&type=recovery",
        { teamMember: false },
      );
    }
  });

  it("člen týmu → recovery e-mail s upozorněním na společné heslo", async () => {
    const mail = email();
    const id = await authUser(mail, true);
    await t.db.execute(sql`INSERT INTO users (id, email) VALUES (${id}, ${mail})`);
    await m.service.forgot(mail, ip());
    expect(m.mailer.recovery).toHaveBeenCalledWith(mail, expect.any(String), { teamMember: true });
  });

  it("starý nepotvrzený účet → smaže se, žádný e-mail", async () => {
    const mail = email();
    const id = await authUser(mail, false, 8);
    await m.service.forgot(mail, ip());
    const left = await t.db.execute(sql`SELECT id FROM auth.users WHERE id = ${id}`);
    expect(left.rows).toHaveLength(0);
    expect(m.admin.generateLink).not.toHaveBeenCalled();
    expect(m.sentCount()).toBe(0);
  });
});

describe("setNewPassword", () => {
  it("po změně hesla odhlásí ostatní session", async () => {
    expect(await m.service.setNewPassword(pw)).toBe(true);
    expect(m.session.updatePassword).toHaveBeenCalledWith(pw);
    expect(m.session.signOutOthers).toHaveBeenCalledTimes(1);
  });

  it("chyba změny hesla → false, nic dalšího", async () => {
    m.session.updatePassword.mockResolvedValueOnce(false);
    expect(await m.service.setNewPassword(pw)).toBe(false);
    expect(m.session.signOutOthers).not.toHaveBeenCalled();
  });
});

describe("login", () => {
  const user = (mail: string, id: string, confirmed = true): AuthAccountUser => ({
    id,
    email: mail,
    confirmed,
    name: "Jan",
  });

  it("úspěch → ensureCustomer vytvoří řádek customers", async () => {
    const mail = email();
    const id = await authUser(mail, true);
    m.session.signInWithPassword.mockResolvedValueOnce(user(mail, id));
    expect(await m.service.login({ email: mail, password: pw }, ip())).toEqual({ ok: true });
    const rows = await t.db.select().from(customers).where(eq(customers.authUserId, id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: mail, name: "Jan" });
  });

  it("špatné heslo → obecné ok:false", async () => {
    expect(await m.service.login({ email: email(), password: pw }, ip())).toEqual({ ok: false });
    expect(m.session.signOut).not.toHaveBeenCalled();
  });

  it("nepotvrzený e-mail → odhlásí, obecné ok:false, žádný řádek customers", async () => {
    const mail = email();
    const id = await authUser(mail, false);
    m.session.signInWithPassword.mockResolvedValueOnce(user(mail, id, false));
    expect(await m.service.login({ email: mail, password: pw }, ip())).toEqual({ ok: false });
    expect(m.session.signOut).toHaveBeenCalledTimes(1);
    expect(await t.db.select().from(customers).where(eq(customers.authUserId, id))).toHaveLength(0);
  });

  it("throttle 10 pokusů / 15 min na e-mail → 11. se ani nezkusí", async () => {
    const mail = email();
    for (let i = 0; i < 10; i++) await m.service.login({ email: mail, password: pw }, ip());
    expect(m.session.signInWithPassword).toHaveBeenCalledTimes(10);
    expect(await m.service.login({ email: mail, password: pw }, ip())).toEqual({ ok: false });
    expect(m.session.signInWithPassword).toHaveBeenCalledTimes(10);
  });

  it("throttle 30 pokusů / 15 min na IP", async () => {
    const addr = ip();
    for (let i = 0; i < 31; i++) await m.service.login({ email: email(), password: pw }, addr);
    expect(m.session.signInWithPassword).toHaveBeenCalledTimes(30);
  });
});

describe("completeVerify", () => {
  it("platný odkaz → ensureCustomer a typ, nikdy signOut", async () => {
    const mail = email();
    const id = await authUser(mail, true);
    m.session.verifyOtp.mockResolvedValueOnce({ id, email: mail, confirmed: true, name: "Eva" });
    expect(await m.service.completeVerify("th", "recovery")).toEqual({
      ok: true,
      type: "recovery",
    });
    expect(m.session.verifyOtp).toHaveBeenCalledWith("th", "recovery");
    expect(await t.db.select().from(customers).where(eq(customers.authUserId, id))).toHaveLength(1);
    expect(m.session.signOut).not.toHaveBeenCalled();
  });

  it("neplatný odkaz → ok:false, nikdy signOut", async () => {
    expect(await m.service.completeVerify("th", "signup")).toEqual({ ok: false });
    expect(m.session.signOut).not.toHaveBeenCalled();
  });
});

describe("deleteAccount", () => {
  async function customer(team: boolean) {
    const mail = email();
    const id = await authUser(mail, true);
    if (team) await t.db.execute(sql`INSERT INTO users (id, email) VALUES (${id}, ${mail})`);
    await t.db.insert(customers).values({ authUserId: id, email: mail });
    return { id, email: mail };
  }

  it("nesouhlasí potvrzovací e-mail → nic se nesmaže", async () => {
    const u = await customer(false);
    expect(await m.service.deleteAccount(u, "jiny@x.cz")).toEqual({
      ok: false,
      reason: "mismatch",
    });
    expect(m.admin.deleteUser).not.toHaveBeenCalled();
    expect(await t.db.select().from(customers).where(eq(customers.authUserId, u.id))).toHaveLength(
      1,
    );
  });

  it("zákazník → smaže auth účet a odhlásí", async () => {
    const u = await customer(false);
    expect(await m.service.deleteAccount(u, ` ${u.email.toUpperCase()} `)).toEqual({ ok: true });
    expect(m.admin.deleteUser).toHaveBeenCalledWith(u.id);
    expect(m.session.signOut).toHaveBeenCalledTimes(1);
  });

  it("člen týmu → jen odpojí customers, auth účet ani users se NEMAŽE", async () => {
    const u = await customer(true);
    expect(await m.service.deleteAccount(u, u.email)).toEqual({ ok: true });
    expect(m.admin.deleteUser).not.toHaveBeenCalled();
    expect(await t.db.select().from(customers).where(eq(customers.authUserId, u.id))).toHaveLength(
      0,
    );
    const team = await t.db.execute(sql`SELECT id FROM users WHERE id = ${u.id}`);
    expect(team.rows).toHaveLength(1);
  });

  it("selhání deleteUser → ok:false, neodhlásí", async () => {
    const u = await customer(false);
    m.admin.deleteUser.mockResolvedValueOnce(false);
    expect(await m.service.deleteAccount(u, u.email)).toEqual({ ok: false, reason: "failed" });
    expect(m.session.signOut).not.toHaveBeenCalled();
  });
});

describe("Supabase admin adaptér", () => {
  it("createUser zakládá nepotvrzený účet se souhlasem v app_metadata", async () => {
    const createUser = vi.fn(async () => ({ data: { user: { id: "u1" } }, error: null }));
    const generateLink = vi.fn(async () => ({
      data: { properties: { hashed_token: "h1" } },
      error: null,
    }));
    const client = { auth: { admin: { createUser, generateLink } } } as unknown as SupabaseClient;
    const admin = createSupabaseCustomerAdmin(client);
    const terms = { version: "v", accepted_at: "t" };
    expect(await admin.createUser({ email: "a@b.cz", password: pw, name: "N", terms })).toEqual({
      ok: true,
      id: "u1",
    });
    expect(createUser).toHaveBeenCalledWith({
      email: "a@b.cz",
      password: pw,
      email_confirm: false,
      app_metadata: { customer_terms: terms },
      user_metadata: { name: "N" },
    });
    expect(await admin.generateLink({ type: "recovery", email: "a@b.cz" })).toBe("h1");
  });

  it("createUser s existujícím e-mailem → exists", async () => {
    const createUser = vi.fn(async () => ({
      data: { user: null },
      error: { code: "email_exists", status: 422 },
    }));
    const client = { auth: { admin: { createUser } } } as unknown as SupabaseClient;
    expect(
      await createSupabaseCustomerAdmin(client).createUser({
        email: "a@b.cz",
        password: pw,
        name: "N",
        terms: { version: "v", accepted_at: "t" },
      }),
    ).toEqual({ ok: false, exists: true });
  });
});
