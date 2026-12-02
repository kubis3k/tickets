import { Text } from "@react-email/components";
import { cs } from "@/lib/i18n/cs";
import {
  CustomerEmailButton,
  CustomerEmailFallback,
  CustomerEmailLayout,
  CustomerEmailNote,
} from "./customer-layout";

export function CustomerRecovery({
  url,
  teamMember = false,
}: {
  url: string;
  teamMember?: boolean;
}) {
  const t = cs.email.customerRecovery;
  return (
    <CustomerEmailLayout preview={t.preview} heading={t.heading}>
      <Text>{t.body}</Text>
      <CustomerEmailButton href={url}>{t.cta}</CustomerEmailButton>
      {teamMember ? <Text style={{ fontWeight: 700 }}>{t.teamNote}</Text> : null}
      <CustomerEmailNote>{t.sessions}</CustomerEmailNote>
      <CustomerEmailNote>{cs.email.linkValidity}</CustomerEmailNote>
      <CustomerEmailFallback href={url} />
      <CustomerEmailNote>{t.ignore}</CustomerEmailNote>
    </CustomerEmailLayout>
  );
}

export default CustomerRecovery;
