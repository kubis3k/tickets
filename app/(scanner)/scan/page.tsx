import { ScanHome } from "@/components/scanner/scan-home";
import { requireAnyMembership } from "@/lib/auth/guards";

export default async function ScanPage() {
  await requireAnyMembership();
  return <ScanHome />;
}
