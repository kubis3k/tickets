"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ComponentProps } from "react";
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

/** Chyba formuláře: po zobrazení dostane fokus (čtečka ji přečte, klávesnice je u ní). */
function FormError({ id, message }: { id: string; message?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  if (!message) return null;
  return (
    <p id={id} ref={ref} tabIndex={-1} role="alert" className="text-sm text-danger outline-none">
      {message}
    </p>
  );
}

function Field({
  id,
  label,
  hint,
  errorId,
  ...input
}: ComponentProps<"input"> & {
  id: string;
  label: string;
  hint?: string;
  /** id chybové hlášky, když je pole neplatné */
  errorId?: string;
}) {
  const describedBy = [hint ? `${id}-hint` : null, errorId ?? null].filter(Boolean).join(" ");
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...input}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function SubmitButton({
  pending,
  label,
  ...rest
}: ComponentProps<typeof Button> & { pending: boolean; label: string }) {
  return (
    <Button
      type="submit"
      className="w-full"
      disabled={pending}
      aria-busy={pending || undefined}
      {...rest}
    >
      {pending ? t.sending : label}
    </Button>
  );
}

/** id chyby pro pole `name`, pokud ho server označil jako neplatné. */
function errorFor(state: CustomerFormState, errorId: string) {
  return (name: string) => (state.error && state.fields?.includes(name) ? errorId : undefined);
}

export function CustomerLoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(loginCustomerAction, initial);
  const err = errorFor(state, "login-error");
  return (
    <form key={state.values?.email ?? ""} action={action} className="space-y-4">
      {notice ? (
        <p
          role="alert"
          className="rounded-control bg-warn-bg p-4 text-sm font-semibold text-warn-fg"
        >
          {notice}
        </p>
      ) : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {/* autocomplete "username": správci hesel tak spárují e-mail s heslem (DECISIONS) */}
      <Field
        id="c-email"
        name="email"
        type="email"
        label={t.email}
        autoComplete="username"
        defaultValue={state.values?.email}
        errorId={err("email")}
        required
      />
      <Field
        id="c-password"
        name="password"
        type="password"
        label={t.password}
        autoComplete="current-password"
        maxLength={PASSWORD_MAX}
        errorId={err("password")}
        required
      />
      <FormError id="login-error" message={state.error} />
      <SubmitButton pending={pending} label={t.signIn} />
      <Link href={CUSTOMER_FORGOT} className={`${customerLinkClass} text-sm`}>
        {t.forgotLink}
      </Link>
    </form>
  );
}

export function CustomerRegisterForm({
  termsHref,
  privacyHref,
}: {
  termsHref: string;
  privacyHref: string;
}) {
  const [state, action, pending] = useActionState(registerCustomerAction, initial);
  const [sentTo, setSentTo] = useState("");
  const err = errorFor(state, "register-error");

  if (state.done) return <CheckEmailPanel email={sentTo} />;

  // Adresu pro „Zkontroluj e-mail“ drží jen klient; server neprozrazuje, zda účet existuje.
  function submit(formData: FormData) {
    setSentTo(String(formData.get("email") ?? "").trim());
    action(formData);
  }

  return (
    // key: po chybě se formulář přemountuje s hodnotami ze stavu (defaultValue)
    <form key={JSON.stringify(state.values ?? {})} action={submit} className="space-y-4">
      <Field
        id="r-name"
        name="name"
        label={t.name}
        autoComplete="name"
        maxLength={100}
        defaultValue={state.values?.name}
        errorId={err("name")}
        required
      />
      <Field
        id="r-email"
        name="email"
        type="email"
        label={t.email}
        autoComplete="email"
        maxLength={254}
        defaultValue={state.values?.email}
        errorId={err("email")}
        required
      />
      <label htmlFor="r-terms" className="flex min-h-11 items-start gap-3 text-sm text-ink">
        <input
          id="r-terms"
          name="terms"
          type="checkbox"
          required
          defaultChecked={state.values?.terms ?? false}
          aria-invalid={err("terms") ? true : undefined}
          aria-describedby={err("terms")}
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
      <FormError id="register-error" message={state.error} />
      <SubmitButton pending={pending} label={t.register} />
    </form>
  );
}

export function CustomerForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initial);
  const [sentTo, setSentTo] = useState("");
  const err = errorFor(state, "forgot-error");

  if (state.done) return <CheckEmailPanel email={sentTo} />;

  function submit(formData: FormData) {
    setSentTo(String(formData.get("email") ?? "").trim());
    action(formData);
  }

  return (
    <form key={state.values?.email ?? ""} action={submit} className="space-y-4">
      <Field
        id="f-email"
        name="email"
        type="email"
        label={t.email}
        autoComplete="email"
        defaultValue={state.values?.email}
        errorId={err("email")}
        required
      />
      <FormError id="forgot-error" message={state.error} />
      <SubmitButton pending={pending} label={t.sendLink} />
    </form>
  );
}

export function CustomerNewPasswordForm() {
  const [state, action, pending] = useActionState(setNewPasswordAction, initial);
  const err = errorFor(state, "new-password-error");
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
        errorId={err("password")}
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
        errorId={err("passwordConfirm")}
        required
      />
      <FormError id="new-password-error" message={state.error} />
      <SubmitButton pending={pending} label={t.savePassword} />
    </form>
  );
}

/** Sbalená sekce smazání účtu; při chybě zůstává otevřená. */
export function CustomerDeleteSection({ email }: { email: string }) {
  const [state, action, pending] = useActionState(deleteCustomerAccountAction, initial);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === email.toLowerCase();
  const err = errorFor(state, "delete-error");
  return (
    <details
      className="rounded-card bg-paper p-4 shadow-card"
      open={open || Boolean(state.error)}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-danger">
        {t.overview.deleteTitle}
      </summary>
      <form action={action} className="space-y-4 pt-2">
        <p className="text-sm text-muted">{t.overview.deleteText}</p>
        <Field
          id="d-email"
          name="confirmEmail"
          type="email"
          label={t.overview.deleteConfirmLabel}
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          errorId={err("confirmEmail")}
          required
        />
        <FormError id="delete-error" message={state.error} />
        <SubmitButton
          pending={pending}
          label={t.overview.deleteButton}
          variant="secondary"
          className="w-full border-danger text-danger"
          disabled={pending || !matches}
        />
      </form>
    </details>
  );
}
