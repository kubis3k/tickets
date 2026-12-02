"use server";

import { redirect } from "next/navigation";
import { requireCustomer } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/auth/supabase-server";
import type { CustomerFormState } from "@/lib/customers/form-state";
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

// public: registrace zákazníka (před identitou; throttle v auth-service, odpověď vždy stejná)
export async function registerCustomerAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    name: formData.get("name"),
    terms: formData.get("terms") === "on",
  });
  if (!parsed.success) return { error: t.errors.invalidRegister };
  await getCustomerAuthService().register(parsed.data, await requestIp());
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
  if (!parsed.success) return { error: t.errors.invalidCredentials };
  const result = await getCustomerAuthService().login(parsed.data, await requestIp());
  if (!result.ok) return { error: t.errors.invalidCredentials };
  redirect(customerNext(parsed.data.next));
}

// public: zapomenuté heslo (před identitou; throttle v auth-service, odpověď vždy stejná)
export async function forgotPasswordAction(
  _prev: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const parsed = forgotSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: t.errors.invalidEmail };
  await getCustomerAuthService().forgot(parsed.data.email, await requestIp());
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
  if (!parsed.success) return { error: t.errors.invalidPassword };
  const ok = await getCustomerAuthService().setNewPassword(parsed.data.password);
  if (!ok) return { error: t.errors.generic };
  redirect(`${CUSTOMER_HOME}?heslo=ulozeno`);
}

export async function signOutCustomerAction(): Promise<void> {
  await requireCustomer();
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
  if (!parsed.success) return { error: t.errors.deleteMismatch };
  const result = await getCustomerAuthService().deleteAccount(user, parsed.data.confirmEmail);
  if (!result.ok) {
    return { error: result.reason === "mismatch" ? t.errors.deleteMismatch : t.errors.generic };
  }
  redirect("/");
}
