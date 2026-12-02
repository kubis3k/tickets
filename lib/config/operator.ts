import { cs } from "@/lib/i18n/cs";

export type Operator = {
  readonly companyName: string | null;
  readonly ico: string | null;
  readonly address: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly salesEmail: string | null;
};

/** Údaje provozovatele. Společnost ještě neexistuje, vše se doplní po jejím vzniku. */
export const operator: Operator = {
  companyName: null,
  ico: null,
  address: null,
  email: null,
  phone: null,
  salesEmail: null,
};

/** Hodnota pro zobrazení; chybějící údaj → „Bude doplněno". */
export function displayOperatorValue(value: string | null): string {
  return value === null || value.trim() === "" ? cs.operator.toBeFilled : value;
}
