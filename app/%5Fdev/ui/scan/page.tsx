import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScanHome } from "@/components/scanner/scan-home";
import { ScannerChrome } from "@/components/scanner/scanner-chrome";
import { isDevToolsEnabled } from "@/lib/config/dev-tools";

export const metadata: Metadata = {
  title: "UI: scanner",
  robots: { index: false, follow: false },
};

// Náhled skutečné kostry scanneru (scanner vyžaduje přihlášení a členství).
export default function DevScanPreviewPage() {
  if (!isDevToolsEnabled()) notFound();
  return (
    <ScannerChrome>
      <ScanHome />
    </ScannerChrome>
  );
}
