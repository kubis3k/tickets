export type CustomerFormState = {
  readonly error?: string;
  /** Akce proběhla (zobrazí se „Zkontroluj e-mail“). Server nikdy nevrací, zda účet existuje. */
  readonly done?: boolean;
};
