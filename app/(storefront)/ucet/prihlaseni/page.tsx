import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CustomerAuthShell } from "@/components/customer/auth-shell";
import { CustomerLoginForm } from "@/components/customer/forms";
import { brand } from "@/lib/config/brand";
import { CUSTOMER_REGISTER } from "@/lib/customers/paths";
import { getCurrentCustomer } from "@/lib/customers/service";
import { cs } from "@/lib/i18n/cs";
import { CUSTOMER_HOME, customerNext } from "@/lib/validation/customer-auth";

export const metadata: Metadata = { title: `${cs.customer.signIn} | ${brand.name}` };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CustomerLoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = customerNext(first(params.next));
  // Jediný známý kód chyby; surová hodnota se nevypisuje.
  const notice = first(params.error) === "expired" ? cs.customer.errors.expired : undefined;

  if (await getCurrentCustomer()) redirect(next);

  const t = cs.customer;
  return (
    <CustomerAuthShell
      title={t.loginTitle}
      subtitle={t.loginSubtitle}
      footer={{ text: t.noAccount, href: CUSTOMER_REGISTER, link: t.registerLink }}
    >
      <CustomerLoginForm next={next === CUSTOMER_HOME ? undefined : next} notice={notice} />
    </CustomerAuthShell>
  );
}
