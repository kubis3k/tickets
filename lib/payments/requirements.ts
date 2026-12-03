import { cs } from "@/lib/i18n/cs";

/**
 * Český popisek pro kód pole z `requirements.currently_due` (např. `individual.verification.document`).
 * Podle prvního segmentu; neznámý kód se nezobrazuje syrově, jen obecnou větou.
 */
export function requirementLabel(code: string): string {
  const head = code.split(".")[0] ?? code;
  return cs.payments.requirements[head] ?? cs.payments.requirementUnknown;
}

/** Unikátní popisky v pořadí prvního výskytu (několik kódů ze stejné skupiny = jeden řádek). */
export function requirementLabels(codes: readonly string[]): string[] {
  return [...new Set(codes.map(requirementLabel))];
}
