"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

/** Kulaté tlačítko obnovení: jen `router.refresh()`, žádná vlastní logika. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-label={cs.admin.dashboard.refresh}
      aria-busy={pending}
      onClick={() => startTransition(() => router.refresh())}
      className="grid size-11 shrink-0 place-items-center rounded-pill border border-line-strong bg-paper text-ink outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
    >
      <RefreshCw className={cn("size-5", pending && "animate-spin")} aria-hidden="true" />
    </button>
  );
}
