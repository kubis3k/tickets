import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  deleteStalePendingAccount,
  findAuthAccountByEmail,
  type AuthAccount,
} from "@/lib/auth/accounts";
import { THROTTLE, hitAll, rule } from "@/lib/auth/throttle";
import type { CustomerUser } from "@/lib/auth/types";
import { users } from "@/lib/db/schema";
import type { AnyDb } from "@/lib/db/types";
import { detachCustomer, ensureCustomer } from "./accounts";
import { CUSTOMER_CONFIRM, CUSTOMER_FORGOT, CUSTOMER_LOGIN } from "./paths";
import { customerTermsVersionLabel } from "./terms";

/**
 * Zákaznické účty: registrace, přihlášení, obnova hesla, potvrzení odkazu, smazání.
 * Jediné místo (mimo přijetí pozvánky a seed), které volá `admin.createUser` a `admin.generateLink`.
 *
 * Invarianty:
 * - heslo se nikdy nenastaví před prokázáním schránky: registrace zakládá účet s náhodným
 *   heslem, zákazník si heslo vytvoří až po potvrzení odkazu (/ucet/nove-heslo?prvni=1);
 * - registrace a obnova hesla mají vždy stejný výsledek (nevrací nic), bez ohledu na to,
 *   zda e-mail existuje, je potvrzený, patří členovi týmu, nebo je vyčerpaný throttle;
 * - při vyčerpaném throttle se žádný e-mail nepošle;
 * - přihlášení vrací jen obecné `{ ok: false }` (špatné heslo, nepotvrzený e-mail, throttle);
 * - žádné logování e-mailů, tokenů ani IP.
 */

export type AuthAccountUser = {
  id: string;
  email: string;
  confirmed: boolean;
  name: string | null;
};

type Terms = { version: string; accepted_at: string };

export interface CustomerAdminAuth {
  createUser(input: {
    email: string;
    password: string;
    name: string;
    terms: Terms;
  }): Promise<{ ok: true; id: string } | { ok: false; exists: boolean }>;
  /** Nepotvrzený účet: aktualizuje jméno a souhlas. Heslo NEMĚNÍ. */
  updatePendingUser(id: string, input: { name: string; terms: Terms }): Promise<boolean>;
  /** Vrací `hashed_token` pro vlastní odkaz, nebo null. */
  generateLink(
    input:
      { type: "signup"; email: string; password: string } | { type: "recovery"; email: string },
  ): Promise<string | null>;
  deleteUser(id: string): Promise<boolean>;
}

/** Operace nad session aktuálního požadavku (cookies). */
export interface CustomerSessionAuth {
  signInWithPassword(email: string, password: string): Promise<AuthAccountUser | null>;
  verifyOtp(tokenHash: string, type: "signup" | "recovery"): Promise<AuthAccountUser | null>;
  updatePassword(password: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** Odhlásí ostatní session téhož uživatele (po změně hesla). */
  signOutOthers(): Promise<void>;
}

export interface CustomerMailer {
  confirm(to: string, url: string): Promise<void>;
  exists(to: string, loginUrl: string, forgotUrl: string): Promise<void>;
  recovery(to: string, url: string, options: { teamMember: boolean }): Promise<void>;
}

export type CustomerAuthDeps = {
  db: AnyDb;
  admin: CustomerAdminAuth;
  session: () => Promise<CustomerSessionAuth>;
  mailer: CustomerMailer;
  appUrl: string;
  now?: () => Date;
  random?: () => number;
  /** Náhodné heslo pro účet před potvrzením e-mailu (nikdo ho nezná). */
  randomPassword?: () => string;
};

/** Nepotvrzená registrace starší než tohle se při další registraci/obnově smaže (zásady OÚ). */
export const PENDING_ACCOUNT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type RegisterInput = { email: string; name: string };
export type LoginInput = { email: string; password: string };

export function createCustomerAuthService(deps: CustomerAuthDeps) {
  const appUrl = deps.appUrl.replace(/\/+$/, "");
  const now = deps.now ?? (() => new Date());
  const randomPassword = deps.randomPassword ?? (() => randomBytes(32).toString("base64url"));

  const linkUrl = (tokenHash: string, type: "signup" | "recovery") =>
    `${appUrl}${CUSTOMER_CONFIRM}?token_hash=${encodeURIComponent(tokenHash)}&type=${type}`;

  /** Throttle odeslání e-mailu: 1/60 s a 5/h na adresu, 20/h na IP. */
  const mailAllowed = (email: string, ip: string) =>
    hitAll(
      deps.db,
      [rule(THROTTLE.mailMinute, email), rule(THROTTLE.mailHour, email), rule(THROTTLE.mailIp, ip)],
      deps.random,
    );

  const findAccount = (email: string) => findAuthAccountByEmail(deps.db, email);

  async function isTeamMember(authUserId: string): Promise<boolean> {
    const [row] = await deps.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, authUserId))
      .limit(1);
    return row !== undefined;
  }

  /**
   * Nepotvrzený účet starší 7 dní bez řádku `users` i `customers` se smaže (zásady OÚ)
   * jedním SQL příkazem přes DB klienta (ne admin API, ne „přečti a smaž").
   * Vrací true, když byl smazán (dál se pokračuje jako s neexistujícím účtem).
   */
  async function purgeStalePending(account: AuthAccount): Promise<boolean> {
    // Rychlé odfiltrování podle přečteného stavu; o smazání rozhoduje až atomický DELETE.
    if (account.confirmed) return false;
    try {
      return await deleteStalePendingAccount(
        deps.db,
        account.id,
        new Date(now().getTime() - PENDING_ACCOUNT_TTL_MS),
      );
    } catch {
      // např. chybějící právo DELETE na auth.users: účet zůstane, registrace pokračuje
      console.error("stale pending account purge failed");
      return false;
    }
  }

  async function sendSignupLink(email: string): Promise<void> {
    // `password` je u typu signup povinný; i kdyby ho Auth u existujícího účtu použil, je náhodný.
    const token = await deps.admin.generateLink({
      type: "signup",
      email,
      password: randomPassword(),
    });
    if (token) await deps.mailer.confirm(email, linkUrl(token, "signup"));
  }

  async function register(input: RegisterInput, ip: string): Promise<void> {
    try {
      if (!(await mailAllowed(input.email, ip))) return;
      const terms: Terms = {
        version: customerTermsVersionLabel(),
        accepted_at: now().toISOString(),
      };

      let account = await findAccount(input.email);
      if (account && (await purgeStalePending(account))) account = null;
      if (!account) {
        const created = await deps.admin.createUser({
          ...input,
          password: randomPassword(),
          terms,
        });
        if (created.ok) return await sendSignupLink(input.email);
        if (!created.exists) return;
        // souběžná registrace stejného e-mailu: pokračuje jako existující účet
        account = await findAccount(input.email);
        if (!account) return;
      }

      if (account.confirmed) {
        await deps.mailer.exists(
          input.email,
          `${appUrl}${CUSTOMER_LOGIN}`,
          `${appUrl}${CUSTOMER_FORGOT}`,
        );
        return;
      }

      // Nepotvrzený účet: heslo se nemění (nikdo ho nezná), jen jméno/souhlas a nový odkaz.
      if (!(await deps.admin.updatePendingUser(account.id, { name: input.name, terms }))) return;
      await sendSignupLink(input.email);
    } catch {
      console.error("customer register failed");
    }
  }

  async function forgot(email: string, ip: string): Promise<void> {
    try {
      if (!(await mailAllowed(email, ip))) return;
      const account = await findAccount(email);
      if (!account || (await purgeStalePending(account))) return;
      const token = await deps.admin.generateLink({ type: "recovery", email });
      if (!token) return;
      await deps.mailer.recovery(email, linkUrl(token, "recovery"), {
        teamMember: await isTeamMember(account.id),
      });
    } catch {
      console.error("customer recovery failed");
    }
  }

  async function login(input: LoginInput, ip: string): Promise<{ ok: boolean }> {
    const allowed = await hitAll(
      deps.db,
      [rule(THROTTLE.loginEmail, input.email), rule(THROTTLE.loginIp, ip)],
      deps.random,
    );
    if (!allowed) return { ok: false };
    const session = await deps.session();
    const user = await session.signInWithPassword(input.email, input.password);
    if (!user) return { ok: false };
    if (!user.confirmed) {
      await session.signOut();
      return { ok: false };
    }
    await ensureCustomer(deps.db, user.id, user.email, user.name);
    return { ok: true };
  }

  /** Potvrzení odkazu z e-mailu. Nikdy neodhlašuje (člen týmu může mít i týmovou session). */
  async function completeVerify(
    tokenHash: string,
    type: "signup" | "recovery",
  ): Promise<{ ok: true; type: "signup" | "recovery" } | { ok: false }> {
    const session = await deps.session();
    const user = await session.verifyOtp(tokenHash, type);
    if (!user || !user.confirmed) return { ok: false };
    await ensureCustomer(deps.db, user.id, user.email, user.name);
    return { ok: true, type };
  }

  /** Nové heslo přihlášeného (po potvrzení / obnově); ostatní session se odhlásí. */
  async function setNewPassword(password: string): Promise<boolean> {
    const session = await deps.session();
    if (!(await session.updatePassword(password))) return false;
    try {
      await session.signOutOthers();
    } catch {
      console.error("customer sign out others failed");
    }
    return true;
  }

  /**
   * Smazání zákaznického účtu. Člen týmu (řádek v `users`): jen odpojí `customers`, auth
   * účet zůstane (jinak by zmizel i týmový přístup). Ostatní: smaže auth účet
   * (FK customers.auth_user_id ON DELETE SET NULL; objednávky a doklady zůstanou).
   */
  async function deleteAccount(
    user: Pick<CustomerUser, "id" | "email">,
    confirmEmail: string,
  ): Promise<{ ok: true } | { ok: false; reason: "mismatch" | "failed" }> {
    if (confirmEmail.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
      return { ok: false, reason: "mismatch" };
    }
    const isTeamMember = await deps.db.transaction(async (tx) => {
      await detachCustomer(tx, user.id);
      const [row] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1);
      return row !== undefined;
    });
    if (!isTeamMember && !(await deps.admin.deleteUser(user.id))) {
      return { ok: false, reason: "failed" };
    }
    const session = await deps.session();
    await session.signOut();
    return { ok: true };
  }

  return { register, forgot, login, completeVerify, setNewPassword, deleteAccount };
}

export type CustomerAuthService = ReturnType<typeof createCustomerAuthService>;

// --- Adaptéry Supabase ---------------------------------------------------------------

function isEmailExists(error: { code?: string; status?: number }): boolean {
  return error.code === "email_exists" || error.status === 422;
}

function toAccount(user: User | null | undefined): AuthAccountUser | null {
  if (!user?.email) return null;
  const name = user.user_metadata?.name;
  return {
    id: user.id,
    email: user.email.toLowerCase(),
    confirmed: Boolean(user.email_confirmed_at),
    name: typeof name === "string" ? name : null,
  };
}

/** Admin (service role) operace. Signups v Supabase jsou vypnuté; účet zakládá jen server. */
export function createSupabaseCustomerAdmin(client: SupabaseClient): CustomerAdminAuth {
  const admin = client.auth.admin;
  return {
    async createUser({ email, password, name, terms }) {
      const { data, error } = await admin.createUser({
        email,
        password,
        email_confirm: false,
        app_metadata: { customer_terms: terms },
        user_metadata: { name },
      });
      if (error || !data.user) return { ok: false, exists: error ? isEmailExists(error) : false };
      return { ok: true, id: data.user.id };
    },
    async updatePendingUser(id, { name, terms }) {
      const { error } = await admin.updateUserById(id, {
        app_metadata: { customer_terms: terms },
        user_metadata: { name },
      });
      return !error;
    },
    async generateLink(input) {
      const { data, error } = await admin.generateLink(input);
      if (error) return null;
      return data.properties?.hashed_token ?? null;
    },
    async deleteUser(id) {
      const { error } = await admin.deleteUser(id);
      return !error;
    },
  };
}

/** Session operace přes serverový klient vázaný na cookies požadavku. */
export function createSupabaseCustomerSession(client: SupabaseClient): CustomerSessionAuth {
  return {
    async signInWithPassword(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      return error ? null : toAccount(data.user);
    },
    async verifyOtp(tokenHash, type) {
      const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
      return error ? null : toAccount(data.user);
    },
    async updatePassword(password) {
      const { error } = await client.auth.updateUser({ password });
      return !error;
    },
    async signOut() {
      await client.auth.signOut();
    },
    async signOutOthers() {
      await client.auth.signOut({ scope: "others" });
    },
  };
}
