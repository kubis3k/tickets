import type { Metadata } from "next";
import Link from "next/link";
import { Ticket } from "lucide-react";
import { PageContainer } from "@/components/storefront/page-container";
import { EmptyState } from "@/components/ui/empty-state";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: `${cs.storefront.myTickets} | ${brand.name}` };

export default function MyTicketsPage() {
  return (
    <PageContainer>
      <h1 className="mb-6 font-display text-4xl font-extrabold">{cs.storefront.myTickets}</h1>
      <EmptyState
        icon={Ticket}
        message={cs.storefront.myTicketsEmpty}
        action={
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            {cs.storefront.backToEvents}
          </Link>
        }
      />
    </PageContainer>
  );
}
