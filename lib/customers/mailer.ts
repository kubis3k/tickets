import "server-only";
import { createElement } from "react";
import { brand } from "@/lib/config/brand";
import { sendEmail, type SendEmailInput } from "@/lib/email/send";
import { CustomerConfirm } from "@/lib/email/templates/customer-confirm";
import { CustomerExists } from "@/lib/email/templates/customer-exists";
import { CustomerRecovery } from "@/lib/email/templates/customer-recovery";
import { cs } from "@/lib/i18n/cs";
import type { CustomerMailer } from "./auth-service";

/** Transakční e-maily zákaznického účtu (bez marketingu a trackingu). */
export function createCustomerMailer(
  send: (input: SendEmailInput) => Promise<unknown> = sendEmail,
): CustomerMailer {
  return {
    async confirm(to, url) {
      await send({
        to,
        subject: cs.email.customerConfirm.subject(brand.name),
        react: createElement(CustomerConfirm, { url }),
      });
    },
    async exists(to, loginUrl, forgotUrl) {
      await send({
        to,
        subject: cs.email.customerExists.subject(brand.name),
        react: createElement(CustomerExists, { loginUrl, forgotUrl }),
      });
    },
    async recovery(to, url, { teamMember }) {
      await send({
        to,
        subject: cs.email.customerRecovery.subject(brand.name),
        react: createElement(CustomerRecovery, { url, teamMember }),
      });
    },
  };
}
