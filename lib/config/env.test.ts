import { beforeEach, describe, expect, it } from "vitest";
import { EnvValidationError, getServerEnv, getStripeEnv, resetServerEnvCache } from "./env";
import { getClientEnv, resetClientEnvCache } from "./env.client";

const validServer = {
  DATABASE_URL: "postgresql://u:secret-pass@host:6543/db",
  DIRECT_URL: "postgresql://u:secret-pass@host:5432/db",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-secret",
  RESEND_API_KEY: "re_secret",
  EMAIL_FROM: "tickets@example.com",
  PLATFORM_ADMIN_EMAIL: "admin@example.com",
};

const validClient = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};

beforeEach(() => {
  resetServerEnvCache();
  resetClientEnvCache();
});

describe("getServerEnv", () => {
  it("projde s validní konfigurací a doplní default EMAIL_DRIVER", () => {
    const env = getServerEnv(validServer);
    expect(env.EMAIL_DRIVER).toBe("resend");
    expect(env.SEED_ADMIN_PASSWORD).toBeUndefined();
  });

  it("chybějící proměnná -> chyba s názvem", () => {
    const { RESEND_API_KEY: _omit, ...rest } = validServer;
    void _omit;
    expect(() => getServerEnv(rest)).toThrow(/RESEND_API_KEY/);
  });

  it("EMAIL_DRIVER=outbox nevyžaduje RESEND_API_KEY ani EMAIL_FROM", () => {
    const { RESEND_API_KEY: _a, EMAIL_FROM: _b, ...rest } = validServer;
    void _a;
    void _b;
    expect(getServerEnv({ ...rest, EMAIL_DRIVER: "outbox" }).EMAIL_DRIVER).toBe("outbox");
  });

  it("EMAIL_DRIVER=resend vyžaduje EMAIL_FROM (hláška jen s názvem)", () => {
    const { EMAIL_FROM: _b, ...rest } = validServer;
    void _b;
    try {
      getServerEnv({ ...rest, EMAIL_DRIVER: "resend" });
      expect.unreachable();
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain("EMAIL_FROM");
      expect(msg).not.toContain("re_secret");
    }
  });

  it("nevalidní proměnná -> chyba s názvem, bez hodnoty", () => {
    const bad = { ...validServer, PLATFORM_ADMIN_EMAIL: "not-an-email-SECRETVALUE" };
    try {
      getServerEnv(bad);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      const msg = (e as Error).message;
      expect(msg).toContain("PLATFORM_ADMIN_EMAIL");
      expect(msg).not.toContain("SECRETVALUE");
    }
  });

  it("nevalidní EMAIL_DRIVER selže", () => {
    expect(() => getServerEnv({ ...validServer, EMAIL_DRIVER: "smtp" })).toThrow(/EMAIL_DRIVER/);
  });

  it("chyba nikdy neobsahuje hodnoty ostatních proměnných", () => {
    try {
      getServerEnv({ ...validServer, DIRECT_URL: "" });
      expect.unreachable();
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain("DIRECT_URL");
      expect(msg).not.toContain("secret");
    }
  });

  it("SKIP_ENV_VALIDATION=1 přeskočí validaci mimo produkci", () => {
    expect(() => getServerEnv({ SKIP_ENV_VALIDATION: "1" })).not.toThrow();
    resetServerEnvCache();
    expect(() =>
      getServerEnv({ SKIP_ENV_VALIDATION: "1", VERCEL_ENV: "preview" }),
    ).not.toThrow();
  });

  it("SKIP_ENV_VALIDATION=1 se ignoruje ve VERCEL_ENV=production", () => {
    expect(() =>
      getServerEnv({ SKIP_ENV_VALIDATION: "1", VERCEL_ENV: "production" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("SKIP_ENV_VALIDATION=1 se ignoruje v NODE_ENV=production runtime", () => {
    expect(() =>
      getServerEnv({ SKIP_ENV_VALIDATION: "1", NODE_ENV: "production" }),
    ).toThrow(EnvValidationError);
  });

  it("SKIP_ENV_VALIDATION=1 v build fázi produkce projde", () => {
    expect(() =>
      getServerEnv({
        SKIP_ENV_VALIDATION: "1",
        NODE_ENV: "production",
        NEXT_PHASE: "phase-production-build",
      }),
    ).not.toThrow();
  });

  it("EMAIL_DRIVER=outbox ve VERCEL_ENV=production selže bez hodnot", () => {
    try {
      getServerEnv({ ...validServer, EMAIL_DRIVER: "outbox", VERCEL_ENV: "production" });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      const msg = (e as Error).message;
      expect(msg).toContain("EMAIL_DRIVER");
      expect(msg).not.toContain("outbox");
      expect(msg).not.toContain("re_secret");
    }
  });

  it("EMAIL_DRIVER=outbox mimo produkci projde", () => {
    expect(getServerEnv({ ...validServer, EMAIL_DRIVER: "outbox", VERCEL_ENV: "preview" }).EMAIL_DRIVER).toBe(
      "outbox",
    );
  });
});

describe("Stripe env", () => {
  const testKey = "sk_test_51AbCdEfGhIjKlMn";
  const whsec = "whsec_AbCd1234";

  it("STRIPE_* jsou v getServerEnv volitelné (build/dev/testy bez Stripe)", () => {
    const env = getServerEnv(validServer);
    expect(env.STRIPE_SECRET_KEY).toBeUndefined();
    expect(env.STRIPE_CONNECT_WEBHOOK_SECRET).toBeUndefined();
  });

  it("prázdná hodnota (zkopírované .env.example) = nenastaveno", () => {
    const env = getServerEnv({ ...validServer, STRIPE_SECRET_KEY: "", STRIPE_CONNECT_WEBHOOK_SECRET: "" });
    expect(env.STRIPE_SECRET_KEY).toBeUndefined();
  });

  it("testovací sk_test_ / rk_test_ a whsec_ projdou", () => {
    expect(getServerEnv({ ...validServer, STRIPE_SECRET_KEY: testKey, STRIPE_CONNECT_WEBHOOK_SECRET: whsec }).STRIPE_SECRET_KEY).toBe(testKey);
    resetServerEnvCache();
    expect(getServerEnv({ ...validServer, STRIPE_SECRET_KEY: "rk_test_Xyz123" }).STRIPE_SECRET_KEY).toBe("rk_test_Xyz123");
    expect(getStripeEnv({ STRIPE_SECRET_KEY: testKey, STRIPE_CONNECT_WEBHOOK_SECRET: whsec })).toEqual({
      STRIPE_SECRET_KEY: testKey,
      STRIPE_CONNECT_WEBHOOK_SECRET: whsec,
    });
  });

  it.each(["sk_live_51AbCdSECRETVALUE", "rk_live_51AbCdSECRETVALUE", "pk_test_51AbCdSECRETVALUE", "sk_test_"])(
    "%s neprojde (getServerEnv i getStripeEnv), chyba bez hodnoty",
    (key) => {
      for (const run of [
        () => getServerEnv({ ...validServer, STRIPE_SECRET_KEY: key }),
        () => getStripeEnv({ STRIPE_SECRET_KEY: key, STRIPE_CONNECT_WEBHOOK_SECRET: whsec }),
      ]) {
        resetServerEnvCache();
        try {
          run();
          expect.unreachable();
        } catch (e) {
          expect(e).toBeInstanceOf(EnvValidationError);
          const msg = (e as Error).message;
          expect(msg).toContain("STRIPE_SECRET_KEY");
          expect(msg).not.toContain("SECRETVALUE");
        }
      }
    },
  );

  it("live klíč neprojde ani se SKIP_ENV_VALIDATION=1 (getStripeEnv validuje vždy)", () => {
    expect(() =>
      getStripeEnv({ SKIP_ENV_VALIDATION: "1", STRIPE_SECRET_KEY: "sk_live_x1", STRIPE_CONNECT_WEBHOOK_SECRET: whsec }),
    ).toThrow(EnvValidationError);
  });

  it("getStripeEnv bez proměnných nebo s neplatným whsec → chyba s názvy", () => {
    expect(() => getStripeEnv({})).toThrow(/STRIPE_SECRET_KEY, STRIPE_CONNECT_WEBHOOK_SECRET/);
    expect(() => getStripeEnv({ STRIPE_SECRET_KEY: testKey, STRIPE_CONNECT_WEBHOOK_SECRET: "secret" })).toThrow(
      /STRIPE_CONNECT_WEBHOOK_SECRET/,
    );
    resetServerEnvCache();
    expect(() => getServerEnv({ ...validServer, STRIPE_CONNECT_WEBHOOK_SECRET: "abc" })).toThrow(
      /STRIPE_CONNECT_WEBHOOK_SECRET/,
    );
  });
});

describe("getClientEnv", () => {
  it("projde s validní konfigurací", () => {
    expect(getClientEnv(validClient).NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("nevalidní URL -> chyba s názvem", () => {
    expect(() => getClientEnv({ ...validClient, NEXT_PUBLIC_SUPABASE_URL: "nope" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/,
    );
  });
});
