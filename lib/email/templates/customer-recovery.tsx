import { Text } from "@react-email/components";
import { cs } from "@/lib/i18n/cs";
import {
  CustomerEmailButton,
  CustomerEmailFallback,
  CustomerEmailLayout,
  CustomerEmailNote,
} from "./customer-layout";

export function CustomerRecovery({ url }: { url: string }) {
  const t = cs.email.customerRecovery;
  return (
    <CustomerEmailLayout preview={t.preview} heading={t.heading}>
      <Text>{t.body}</Text>
      <CustomerEmailButton href={url}>{t.cta}</CustomerEmailButton>
      <CustomerEmailNote>{cs.email.linkValidity}</CustomerEmailNote>
      <CustomerEmailFallback href={url} />
      <CustomerEmailNote>{t.ignore}</CustomerEmailNote>
    </CustomerEmailLayout>
  );
}

export default CustomerRecovery;
