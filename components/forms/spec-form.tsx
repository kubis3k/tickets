"use client";

import { Fragment, useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cs } from "@/lib/i18n/cs";
import type { OrgFormState } from "@/lib/orgs/state";
import { cn } from "@/lib/utils";

/**
 * Formulář popsaný daty (specifikace polí) napojený na server action přes `useActionState`.
 * Žádná business logika: sestavení polí a překlady dělá server, validace a zápis server action.
 * Po chybě validace se vrací odeslané hodnoty (`state.values`), po úspěchu s `resetOnSuccess`
 * se formulář vyčistí.
 */

type Base = { name: string; label: string; hint?: string };

export type FieldSpec =
  | (Base & { kind: "text"; value?: string; inputMode?: "text" | "numeric" | "decimal"; autoComplete?: string })
  | (Base & { kind: "textarea"; value?: string; rows?: number })
  | (Base & { kind: "datetime"; value?: string })
  | (Base & { kind: "select"; value?: string; options: ReadonlyArray<{ value: string; label: string }> })
  | (Base & { kind: "checkbox"; checked: boolean })
  | (Base & { kind: "checks"; selected: ReadonlyArray<string>; options: ReadonlyArray<{ value: string; label: string }> })
  | (Base & { kind: "file"; accept: string })
  | { kind: "hidden"; name: string; value: string }
  | { kind: "group"; legend: string; hint?: string; collapsible?: boolean; fields: ReadonlyArray<FieldSpec> };

export type SpecFormAction = (prev: OrgFormState, formData: FormData) => Promise<OrgFormState>;

const controlClass =
  "w-full min-w-0 rounded-control border border-line-strong bg-paper px-4 text-base text-ink outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger";

const checkLabelClass = "flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink";
const checkInputClass = "size-5 shrink-0 accent-accent outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2";

function ChecksField({
  spec,
  id,
  error,
}: {
  spec: Extract<FieldSpec, { kind: "checks" }>;
  id: string;
  error: string | undefined;
}) {
  const [selected, setSelected] = useState<ReadonlyArray<string>>(spec.selected);
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="space-y-1">
      <legend className="text-[13px] font-semibold text-ink">{spec.label}</legend>
      {spec.hint ? <p className="text-xs text-muted">{spec.hint}</p> : null}
      <div className="flex flex-col">
        {spec.options.map((o) => (
          <label key={o.value} className={checkLabelClass}>
            <input
              type="checkbox"
              name={spec.name}
              value={o.value}
              checked={selected.includes(o.value)}
              onChange={(e) =>
                setSelected((cur) => (e.target.checked ? [...cur, o.value] : cur.filter((v) => v !== o.value)))
              }
              className={checkInputClass}
            />
            {o.label}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function Fields({
  specs,
  state,
  baseId,
}: {
  specs: ReadonlyArray<FieldSpec>;
  state: OrgFormState;
  baseId: string;
}) {
  const errors = state.fieldErrors ?? {};
  const submitted = state.values;
  return (
    <>
      {specs.map((spec, index) => {
        if (spec.kind === "hidden") {
          return <input key={spec.name} type="hidden" name={spec.name} value={spec.value} />;
        }
        if (spec.kind === "group") {
          const inner = (
            <div className="space-y-4">
              {spec.hint ? <p className="text-xs text-muted">{spec.hint}</p> : null}
              <Fields specs={spec.fields} state={state} baseId={baseId} />
            </div>
          );
          if (spec.collapsible) {
            const touched = spec.fields.some(
              (f) => f.kind !== "hidden" && f.kind !== "group" && (errors[f.name] || (submitted?.[f.name] ?? "") !== ""),
            );
            return (
              <details key={`g-${index}`} open={touched} className="rounded-control border border-line-strong p-4">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink">
                  {spec.legend}
                </summary>
                <div className="pt-3">{inner}</div>
              </details>
            );
          }
          return (
            <fieldset key={`g-${index}`} className="space-y-4 rounded-control border border-line-strong p-4">
              <legend className="px-1 text-sm font-semibold text-ink">{spec.legend}</legend>
              {inner}
            </fieldset>
          );
        }

        const id = `${baseId}-${spec.name}`;
        const error = errors[spec.name];
        const describedBy = [spec.hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

        if (spec.kind === "checks") {
          return <ChecksField key={spec.name} spec={spec} id={id} error={error} />;
        }
        if (spec.kind === "checkbox") {
          const checked = submitted ? submitted[spec.name] === "on" : spec.checked;
          return (
            <div key={spec.name} className="space-y-1">
              <label className={checkLabelClass}>
                <input
                  type="checkbox"
                  name={spec.name}
                  defaultChecked={checked}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  className={checkInputClass}
                />
                {spec.label}
              </label>
              {spec.hint ? (
                <p id={`${id}-hint`} className="text-xs text-muted">
                  {spec.hint}
                </p>
              ) : null}
              {error ? (
                <p id={`${id}-error`} role="alert" className="text-xs text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          );
        }

        const value = submitted?.[spec.name] ?? ("value" in spec ? (spec.value ?? "") : "");
        return (
          <div key={spec.name} className="space-y-1">
            <Label htmlFor={id}>{spec.label}</Label>
            {spec.kind === "textarea" ? (
              <textarea
                id={id}
                name={spec.name}
                rows={spec.rows ?? 4}
                defaultValue={value}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className={cn(controlClass, "min-h-24 py-3")}
              />
            ) : spec.kind === "select" ? (
              <select
                id={id}
                name={spec.name}
                defaultValue={value}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className={cn(controlClass, "h-12")}
              >
                {spec.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : spec.kind === "file" ? (
              <input
                id={id}
                name={spec.name}
                type="file"
                accept={spec.accept}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className={cn(controlClass, "h-auto min-h-12 py-2.5 text-sm file:mr-3 file:rounded-pill file:border-0 file:bg-accent-soft file:px-4 file:py-2 file:text-sm file:font-semibold file:text-accent")}
              />
            ) : (
              <Input
                id={id}
                name={spec.name}
                type={spec.kind === "datetime" ? "datetime-local" : "text"}
                inputMode={spec.kind === "text" ? spec.inputMode : undefined}
                autoComplete={spec.kind === "text" ? (spec.autoComplete ?? "off") : undefined}
                defaultValue={value}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
              />
            )}
            {spec.hint ? (
              <p id={`${id}-hint`} className="text-xs text-muted">
                {spec.hint}
              </p>
            ) : null}
            {error ? (
              <p id={`${id}-error`} role="alert" className="text-xs text-danger">
                {error}
              </p>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export function SpecForm({
  action,
  fields,
  submitLabel,
  resetOnSuccess = false,
  submitVariant = "default",
  disabled = false,
  className,
}: {
  action: SpecFormAction;
  fields: ReadonlyArray<FieldSpec>;
  submitLabel: string;
  resetOnSuccess?: boolean;
  submitVariant?: "default" | "secondary";
  disabled?: boolean;
  className?: string;
}) {
  const baseId = useId();
  const [resetKey, setResetKey] = useState(0);
  // Obalení jen kvůli vyčištění formuláře; akce s redirectem (nová akce) se předává beze změny.
  const wrapped: SpecFormAction = async (prev, formData) => {
    const next = await action(prev, formData);
    if (next.ok) setResetKey((k) => k + 1);
    return next;
  };
  const [state, formAction, pending] = useActionState(resetOnSuccess ? wrapped : action, {});

  return (
    <form action={formAction} className={cn("space-y-4", className)}>
      <Fragment key={resetKey}>
        <Fields specs={fields} state={state} baseId={baseId} />
      </Fragment>
      {state.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state.ok && state.message ? (
        <p role="status" className="text-sm text-success-fg">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" variant={submitVariant} disabled={pending || disabled} aria-busy={pending}>
        {pending ? cs.eventUi.saving : submitLabel}
      </Button>
    </form>
  );
}
