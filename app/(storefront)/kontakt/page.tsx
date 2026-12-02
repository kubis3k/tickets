import type { Metadata } from "next";
import { PageContainer } from "@/components/storefront/page-container";
import { brand } from "@/lib/config/brand";
import { displayOperatorValue, operator } from "@/lib/config/operator";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: `${cs.storefront.contactTitle} | ${brand.name}` };

const rows = [
  [cs.operator.companyName, operator.companyName],
  [cs.operator.ico, operator.ico],
  [cs.operator.address, operator.address],
  [cs.operator.email, operator.email],
  [cs.operator.phone, operator.phone],
] as const;

export default function ContactPage() {
  return (
    <PageContainer>
      <h1 className="mb-6 font-display text-4xl font-extrabold">{cs.storefront.contactTitle}</h1>
      <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-base">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd>{displayOperatorValue(value)}</dd>
          </div>
        ))}
      </dl>
    </PageContainer>
  );
}
