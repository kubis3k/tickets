import { Link, Text } from "@react-email/components";
import { cs } from "@/lib/i18n/cs";
import { CustomerEmailButton, CustomerEmailLayout, CustomerEmailNote } from "./customer-layout";

/** Registrace na už potvrzený e-mail: žádný token, jen odkazy na přihlášení a obnovu hesla. */
export function CustomerExists({ loginUrl, forgotUrl }: { loginUrl: string; forgotUrl: string }) {
  const t = cs.email.customerExists;
  return (
    <CustomerEmailLayout preview={t.preview} heading={t.heading}>
      <Text>{t.body}</Text>
      <CustomerEmailButton href={loginUrl}>{t.login}</CustomerEmailButton>
      <Text>
        <Link href={forgotUrl}>{t.recover}</Link>
      </Text>
      <CustomerEmailNote>{t.ignore}</CustomerEmailNote>
    </CustomerEmailLayout>
  );
}

export default CustomerExists;
