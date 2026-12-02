/**
 * Verze dokumentů, se kterými zákazník souhlasí při registraci (ukládá se do
 * `app_metadata.customer_terms`). Musí odpovídat blockquote „Verze X" v docs/legal
 * (hlídá terms.test.ts).
 */
export const CUSTOMER_TERMS_VERSION = { vop: "0.1", privacy: "0.1" } as const;

export function customerTermsVersionLabel(): string {
  return `vop-${CUSTOMER_TERMS_VERSION.vop}+privacy-${CUSTOMER_TERMS_VERSION.privacy}`;
}
