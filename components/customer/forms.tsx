"use client";

import Link from "next/link";
import { useActionState, useState, type ComponentProps } from "react";
import {
  deleteCustomerAccountAction,
  forgotPasswordAction,
  loginCustomerAction,
  registerCustomerAction,
  setNewPasswordAction,
} from "@/app/(storefront)/ucet/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CustomerFormState } from "@/lib/customers/form-state";
import { CUSTOMER_FORGOT } from "@/lib/customers/paths";
import { cs } from "@/lib/i18n/cs";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/validation/customer-auth";
import { customerLinkClass } from "./auth-shell";
import { CheckEmailPanel } from "./check-email-panel";

const initial: CustomerFormState = {};
const t = cs.customer;

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

function Field({
  id,
  label,
  hint,
  ...input
}: ComponentProps<"input"> & { id: string; label: string; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function CustomerLoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(loginCustomerAction, initial);
  return (
    <form action={action} className="space-y-4">
      {notice ? (
        <p role="alert" className="rounded-control bg-warn-bg p-4 text-sm font-semibold text-warn-fg">
          {notice}
        </p>
      ) : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field id="c-email" name="email" type="email" label={t.email} autoComplete="username" required />
      <Field
        id="c-password"
        name="password"
        type="password"
        label={t.password}
        autoComplete="current-password"
        maxLength={PASSWORD_MAX}
        required
      />
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {t.signIn}
      </Button>
      <Link href={CUSTOMER_FORGOT} className={`${customerLinkClass} text-sm`}>
        {t.forgotLink}
      </Link>
    </form>
  );
}

export function CustomerRegisterForm({ termsHref, privacyHref }: { termsHref: string; privacyHref: string }) {
  const [state, action, pending] = useActionState(registerCustomerAction, initial);
  const [sentTo, setSentTo] = useState("");

  if (state.done) return <CheckEmailPanel email={sentTo} />;

  // Adresu pro „Zkontroluj e-mail“ drží jen klient; server neprozrazuje, zda účet existuje.
  function submit(formData: FormData) {
    setSentTo(String(formData.get("email") ?? "").trim());
    action(formData);
  }

  return (
    <form action={submit} className="space-y-4">
      <Field id="r-name" name="name" label={t.name} autoComplete="name" maxLength={100} required />
      <Field id="r-email" name="email" type="email" label={t.email} autoComplete="email" maxLength={254} required />
      <Field
        id="r-password"
        name="password"
        type="password"
        label={t.password}
        hint={t.passwordHint}
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        required
      />
      <label htmlFor="r-terms" className="flex min-h-11 items-start gap-3 text-sm text-ink">
        <input
          id="r-terms"
          name="terms"
          type="checkbox"
          required
          className="mt-0.5 size-5 shrink-0 accent-accent"
        />
        <span>
          {t.termsPrefix}
          <Link href={termsHref} target="_blank" className="font-semibold text-accent underline">
            {t.termsLink}
          </Link>
          {t.termsJoin}
          <Link href={privacyHref} target="_blank" className="font-semibold text-accent underline">
            {t.privacyLink}
          </Link>
          {t.termsSuffix}
        </span>
      </label>
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {t.register}
      </Button>
    </form>
  );
}

export function CustomerForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initial);
  const [sentTo, setSentTo] = useState("");

  if (state.done) return <CheckEmailPanel email={sentTo} />;

  function submit(formData: FormData) {
    setSentTo(String(formData.get("email") ?? "").trim());
    action(formData);
  }

  return (
    <form action={submit} className="space-y-4">
      <Field id="f-email" name="email" type="email" label={t.email} autoComplete="email" required />
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {t.sendLink}
      </Button>
    </form>
  );
}

export function CustomerNewPasswordForm() {
  const [state, action, pending] = useActionState(setNewPasswordAction, initial);
  return (
    <form action={action} className="space-y-4">
      <Field
        id="n-password"
        name="password"
        type="password"
        label={t.password}
        hint={t.passwordHint}
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        required
      />
      <Field
        id="n-password-confirm"
        name="passwordConfirm"
        type="password"
        label={t.passwordConfirm}
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        required
      />
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {t.savePassword}
      </Button>
    </form>
  );
}

export function CustomerDeleteForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(deleteCustomerAccountAction, initial);
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === email.toLowerCase();
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-muted">{t.overview.deleteText}</p>
      <Field
        id="d-email"
        name="confirmEmail"
        type="email"
        label={t.overview.deleteConfirmLabel}
        autoComplete="off"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        required
      />
      <FormError message={state.error} />
      <Button
        type="submit"
        variant="secondary"
        className="w-full border-danger text-danger"
        disabled={pending || !matches}
      >
        {t.overview.deleteButton}
      </Button>
    </form>
  );
}
