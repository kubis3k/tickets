import type { Metadata } from "next";
import { CustomerAuthShell } from "@/components/customer/auth-shell";
import { CustomerForgotForm } from "@/components/customer/forms";
import { brand } from "@/lib/config/brand";
import { CUSTOMER_LOGIN } from "@/lib/customers/paths";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: `${cs.customer.forgotTitle} | ${brand.name}` };

export default function CustomerForgotPage() {
  const t = cs.customer;
  return (
    <CustomerAuthShell
      title={t.forgotTitle}
      subtitle={t.forgotSubtitle}
      footer={{ text: t.haveAccount, href: CUSTOMER_LOGIN, link: t.loginLink }}
    >
      <CustomerForgotForm />
    </CustomerAuthShell>
  );
}
