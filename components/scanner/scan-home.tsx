import { ScanLine } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { cs } from "@/lib/i18n/cs";

/** Obsah úvodní stránky scanneru; sdílí ho stránka i dev náhled. */
export function ScanHome() {
  return <EmptyState onDark icon={ScanLine} message={cs.scanner.comingSoon} />;
}
