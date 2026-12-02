import type { Metadata } from "next";
import { Ticket } from "lucide-react";
import { CustomerDeleteForm } from "@/components/customer/forms";
import { PageContainer } from "@/components/storefront/page-container";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireCustomer } from "@/lib/auth/guards";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";
import { signOutCustomerAction } from "./actions";

export const metadata: Metadata = { title: `${cs.customer.overview.title} | ${brand.name}` };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const customer = await requireCustomer();
  const params = await searchParams;
  const t = cs.customer;
  const passwordSaved = params.heslo === "ulozeno";

  return (
    <PageContainer>
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="font-display text-4xl text-ink">{t.overview.title}</h1>
        {passwordSaved ? (
          <p
            role="status"
            className="rounded-control bg-success-bg p-4 text-sm font-semibold text-success-fg"
          >
            {t.passwordSaved}
          </p>
        ) : null}

        <Card className="rounded-[20px] shadow-card">
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-[0.15em] text-muted uppercase">
                {t.overview.profile}
              </p>
              {customer.name ? (
                <p className="mt-1 text-lg font-semibold text-ink">{customer.name}</p>
              ) : null}
              <p className="text-sm break-all text-muted" data-testid="customer-email">
                {customer.email}
              </p>
            </div>
            <form action={signOutCustomerAction}>
              <Button type="submit" variant="secondary">
                {t.signOut}
              </Button>
            </form>
          </CardContent>
        </Card>

        <section aria-labelledby="tickets-title" className="space-y-3">
          <h2 id="tickets-title" className="font-display text-2xl text-ink">
            {t.overview.ticketsTitle}
          </h2>
          <EmptyState
            icon={Ticket}
            message={t.overview.ticketsEmpty}
            action={<p className="text-sm text-muted">{t.overview.ticketsEmptyHint}</p>}
          />
        </section>

        <details className="rounded-card bg-paper p-4 shadow-card">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-danger">
            {t.overview.deleteTitle}
          </summary>
          <div className="pt-2">
            <CustomerDeleteForm email={customer.email} />
          </div>
        </details>
      </div>
    </PageContainer>
  );
}
