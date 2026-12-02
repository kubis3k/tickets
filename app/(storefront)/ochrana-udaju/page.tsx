import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";
import { readLegalDoc } from "@/lib/legal/load";

export const dynamic = "force-static";

export const metadata: Metadata = { title: `${cs.storefront.legal.privacy} | ${brand.name}` };

export default function Page() {
  return <LegalDocument doc={readLegalDoc("04_ZASADY_OU.md")} />;
}
