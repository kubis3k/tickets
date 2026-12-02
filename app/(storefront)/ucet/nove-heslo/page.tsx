import type { Metadata } from "next";
import { CustomerAuthShell } from "@/components/customer/auth-shell";
import { CustomerNewPasswordForm } from "@/components/customer/forms";
import { requireCustomer } from "@/lib/auth/guards";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: `${cs.customer.newPasswordTitle} | ${brand.name}` };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CustomerNewPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireCustomer();
  // `prvni=1` (po potvrzení registrace) mění jen texty; o stavu účtu nic neříká.
  const first = (await searchParams).prvni === "1";
  const t = cs.customer;
  return (
    <CustomerAuthShell
      title={first ? t.firstPasswordTitle : t.newPasswordTitle}
      subtitle={first ? t.firstPasswordSubtitle : t.newPasswordSubtitle}
    >
      <CustomerNewPasswordForm />
    </CustomerAuthShell>
  );
}
