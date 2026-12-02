export type CustomerFormValues = {
  readonly email?: string;
  readonly name?: string;
  readonly terms?: boolean;
};

export type CustomerFormState = {
  readonly error?: string;
  /** Pole s chybou (aria-invalid). */
  readonly fields?: readonly string[];
  /** Hodnoty k obnovení formuláře po chybě. Heslo se nikdy nevrací. */
  readonly values?: CustomerFormValues;
  /** Akce proběhla (zobrazí se „Zkontroluj e-mail“). Server nikdy nevrací, zda účet existuje. */
  readonly done?: boolean;
};

/** Pole z cest Zod chyb (první segment). */
export function issueFields(issues: readonly { path: readonly PropertyKey[] }[]): string[] {
  return [...new Set(issues.map((i) => String(i.path[0] ?? "")).filter(Boolean))];
}
