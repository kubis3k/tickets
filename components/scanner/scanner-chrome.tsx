import type { ReactNode } from "react";
import { OnlineStatus } from "@/components/scanner/online-status";
import { cs } from "@/lib/i18n/cs";

/** Jediná tmavá obrazovka aplikace. Bez dat a bez guardu; guard je v layoutu. */
export function ScannerChrome({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-night text-paper">
      <header className="flex items-center justify-between gap-4 border-b border-night-raised bg-night-surface px-4 py-2">
        <p className="font-display text-xl">{cs.scanner.pickEvent}</p>
        <OnlineStatus />
      </header>
      <main className="flex flex-1 flex-col px-4 py-6">{children}</main>
    </div>
  );
}
