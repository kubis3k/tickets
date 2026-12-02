import { z } from "zod";

/** Domovská stránka zákaznického účtu a výchozí cíl po přihlášení / potvrzení. */
export const CUSTOMER_HOME = "/ucet";

export const PASSWORD_MIN = 10;
/** bcrypt v Supabase Auth bere nejvýš 72 bajtů; delší heslo by se tiše zkrátilo. */
export const PASSWORD_MAX = 72;

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

/**
 * `next` jen do zákaznické části: `/ucet`, `/ucet/…` s jednoduchými segmenty a volitelný
 * query string. Žádné `..`, `%`, zpětná lomítka ani řídicí znaky (open redirect, traversal).
 */
const CUSTOMER_NEXT = /^\/ucet(?:\/(?:[a-z0-9-]+\/?)*)?(?:\?[A-Za-z0-9=&_-]*)?$/;

export const customerNextSchema = z.string().max(2048).regex(CUSTOMER_NEXT);

export function customerNext(next: string | null | undefined): string {
  const parsed = customerNextSchema.safeParse(next);
  return parsed.success ? parsed.data : CUSTOMER_HOME;
}

/**
 * Registrace bez hesla: heslo si zákazník vytvoří až po potvrzení e-mailu (jinak by šlo
 * předregistrovat cizí e-mail se známým heslem).
 */
export const registerSchema = z.object({
  email,
  name: z.string().trim().min(1).max(100),
  terms: z.literal(true),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(PASSWORD_MAX),
  next: customerNextSchema.optional(),
});

export const forgotSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, passwordConfirm: z.string().max(PASSWORD_MAX) })
  .refine((v) => v.password === v.passwordConfirm, { path: ["passwordConfirm"] });

export const deleteAccountSchema = z.object({ confirmEmail: email });

/** Odkaz z e-mailu: jen potvrzení registrace a obnova hesla. */
export const customerVerifySchema = z.object({
  token_hash: z.string().min(1).max(2048),
  type: z.enum(["signup", "recovery"]),
  next: customerNextSchema.optional(),
});

export type CustomerVerifyType = z.infer<typeof customerVerifySchema>["type"];
