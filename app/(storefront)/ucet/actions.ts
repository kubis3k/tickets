"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { requireCustomer, requireCustomerSession } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/auth/supabase-server";
import { issueFields, type CustomerFormState } from "@/lib/customers/form-state";
import { getCustomerAuthService, requestIp } from "@/lib/customers/service";
import { cs } from "@/lib/i18n/cs";
import {
  CUSTOMER_HOME,
  customerNext,
  deleteAccountSchema,
  forgotSchema,
  loginSchema,
  newPasswordSchema,
  registerSchema,
} from "@/lib/validation/customer-auth";

const t = cs.customer;
const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

// public: registrace zákazníka (před identitou). Odpověď hned a vždy stejná; práce (throttle,
// účet, e-mail) běží až po odeslání odpovědi přes after(), aby čas neprozradil stav účtu.
export async function registerCustomerAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name"),
    terms: formData.get("terms") === "on",
  });
  if (!parsed.success) {
    return {
      error: t.errors.invalidRegister,
      fields: issueFields(parsed.error.issues),
      values: {
        email: text(formData.get("email")),
        name: text(formData.get("name")),
        terms: formData.get("terms") === "on",
      },
    };
  }
  const ip = await requestIp();
  const input = { email: parsed.data.email, name: parsed.data.name };
  after(() => getCustomerAuthService().register(input, ip));
  return { done: true };
}

// public: přihlášení zákazníka (před identitou; throttle v auth-service, chyba vždy obecná)
export async function loginCustomerAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  const failed: CustomerFormState = {
    error: t.errors.invalidCredentials,
    fields: ["email", "password"],
    values: { email: text(formData.get("email")) },
  };
  if (!parsed.success) return failed;
  const result = await getCustomerAuthService().login(parsed.data, await requestIp());
  if (!result.ok) return failed;
  redirect(customerNext(parsed.data.next));
}

// public: zapomenuté heslo (před identitou). Odpověď hned a vždy stejná; práce přes after().
export async function forgotPasswordAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const parsed = forgotSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return {
      error: t.errors.invalidEmail,
      fields: ["email"],
      values: { email: text(formData.get("email")) },
    };
  }
  const ip = await requestIp();
  const email = parsed.data.email;
  after(() => getCustomerAuthService().forgot(email, ip));
  return { done: true };
}

export async function setNewPasswordAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  await requireCustomer();
  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    passwordConfirm: formData.get("passwordConfirm"),
  });
  if (!parsed.success) {
    const fields = issueFields(parsed.error.issues);
    return fields.includes("password")
      ? { error: t.errors.passwordLength, fields: ["password"] }
      : { error: t.errors.passwordMismatch, fields: ["passwordConfirm"] };
  }
  const ok = await getCustomerAuthService().setNewPassword(parsed.data.password);
  if (!ok) return { error: t.errors.generic };
  redirect(`${CUSTOMER_HOME}?heslo=ulozeno`);
}

/** Odhlášení z hlavičky i z účtu: stačí jakákoli session (i člen týmu bez `customers`). */
export async function signOutCustomerAction(): Promise<void> {
  await requireCustomerSession();
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function deleteCustomerAccountAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const user = await requireCustomer();
  const parsed = deleteAccountSchema.safeParse({ confirmEmail: formData.get("confirmEmail") });
  if (!parsed.success) return { error: t.errors.deleteMismatch, fields: ["confirmEmail"] };
  const result = await getCustomerAuthService().deleteAccount(user, parsed.data.confirmEmail);
  if (!result.ok) {
    return {
      error: result.reason === "mismatch" ? t.errors.deleteMismatch : t.errors.generic,
      fields: ["confirmEmail"],
    };
  }
  redirect("/");
}
