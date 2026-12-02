import type { Metadata } from "next";
import { PageContainer } from "@/components/storefront/page-container";
import { LegalDocument } from "@/components/legal/legal-document";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";
import { readLegalDoc } from "@/lib/legal/load";

export const dynamic = "force-static";

export const metadata: Metadata = { title: `${cs.storefront.legal.terms} | ${brand.name}` };

export default function Page() {
  return (
    <PageContainer>
      <LegalDocument doc={readLegalDoc("01_VOP_ZAKAZNICI.md")} />
    </PageContainer>
  );
}
