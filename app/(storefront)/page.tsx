import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { brand } from "@/lib/config/brand";
import { operator } from "@/lib/config/operator";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: brand.name };

export default function StorefrontHome() {
  const href = operator.salesEmail ? `mailto:${operator.salesEmail}` : "/kontakt";
  return (
    <>
      <h1 className="mb-6 font-display text-4xl font-extrabold">{cs.storefront.homeTitle}</h1>
      <EmptyState
        icon={CalendarDays}
        message={cs.storefront.homeEmpty}
        action={
          <Link
            href={href}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            {cs.storefront.forOrganizers}
          </Link>
        }
      />
    </>
  );
}
