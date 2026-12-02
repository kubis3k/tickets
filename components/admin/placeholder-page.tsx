import { Hourglass } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ORG_NAV, type OrgNavKey } from "@/lib/admin/nav";
import { cs } from "@/lib/i18n/cs";

/** Stránka sekce, která ještě nemá obsah (fáze z konfigurace menu). Žádná data. */
export function PlaceholderPage({ navKey, slug }: { navKey: OrgNavKey; slug: string }) {
  const phase = ORG_NAV.find((i) => i.key === navKey)?.phase ?? 0;
  return (
    <main className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">{cs.admin.nav[navKey]}</h1>
      <EmptyState
        icon={Hourglass}
        message={cs.admin.placeholder.comingInPhase(phase)}
        action={
          <Link href={`/admin/${slug}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {cs.admin.placeholder.backToOverview}
          </Link>
        }
      />
    </main>
  );
}
