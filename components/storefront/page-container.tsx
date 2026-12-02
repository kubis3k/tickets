import type { ReactNode } from "react";

/** Kontejner obyčejných stránek storefrontu (úvodní stránka je full-bleed a ho nepoužívá). */
export function PageContainer({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1120px] px-4 py-8">{children}</div>;
}
