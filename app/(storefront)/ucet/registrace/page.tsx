import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CustomerAuthShell } from "@/components/customer/auth-shell";
import { CustomerRegisterForm } from "@/components/customer/forms";
import { brand } from "@/lib/config/brand";
import { CUSTOMER_LOGIN } from "@/lib/customers/paths";
import { getCurrentCustomer } from "@/lib/customers/service";
import { cs } from "@/lib/i18n/cs";
import { CUSTOMER_HOME } from "@/lib/validation/customer-auth";

export const metadata: Metadata = { title: `${cs.customer.register} | ${brand.name}` };

export default async function CustomerRegisterPage() {
  if (await getCurrentCustomer()) redirect(CUSTOMER_HOME);
  const t = cs.customer;
  return (
    <CustomerAuthShell
      title={t.registerTitle}
      subtitle={t.registerSubtitle}
      footer={{ text: t.haveAccount, href: CUSTOMER_LOGIN, link: t.loginLink }}
    >
      <CustomerRegisterForm termsHref="/obchodni-podminky" privacyHref="/ochrana-udaju" />
    </CustomerAuthShell>
  );
}
