import { ScanLine } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { requireAnyMembership } from "@/lib/auth/guards";
import { cs } from "@/lib/i18n/cs";

export default async function ScanHome() {
  await requireAnyMembership();
  return <EmptyState onDark icon={ScanLine} message={cs.scanner.comingSoon} />;
}
