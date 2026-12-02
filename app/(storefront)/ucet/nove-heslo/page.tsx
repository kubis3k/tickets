import type { Metadata } from "next";
import { CustomerAuthShell } from "@/components/customer/auth-shell";
import { CustomerNewPasswordForm } from "@/components/customer/forms";
import { requireCustomer } from "@/lib/auth/guards";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: `${cs.customer.newPasswordTitle} | ${brand.name}` };

export default async function CustomerNewPasswordPage() {
  await requireCustomer();
  const t = cs.customer;
  return (
    <CustomerAuthShell title={t.newPasswordTitle} subtitle={t.newPasswordSubtitle}>
      <CustomerNewPasswordForm />
    </CustomerAuthShell>
  );
}
