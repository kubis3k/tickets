import type { Metadata } from "next";
import { PageContainer } from "@/components/storefront/page-container";
import { LegalDocument } from "@/components/legal/legal-document";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";
import { readLegalDoc } from "@/lib/legal/load";

export const dynamic = "force-static";

export const metadata: Metadata = { title: `${cs.storefront.legal.cookies} | ${brand.name}` };

export default function Page() {
  // Nadpis souboru zmiňuje i interní specifikaci lišty, veřejně ukazujeme jen zásady.
  const doc = { ...readLegalDoc("05_COOKIES.md"), title: cs.storefront.legal.cookiesTitle };
  return (
    <PageContainer>
      <LegalDocument doc={doc} />
    </PageContainer>
  );
}
