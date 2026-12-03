import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { OrgSwitcher } from "@/components/admin/org-switcher";
import { isDevToolsEnabled } from "@/lib/config/dev-tools";
import { parseEventListTab } from "@/lib/events/tabs";
import type { AccountUiState } from "@/lib/payments/connect";
import { EventsPreview, type PreviewView } from "./preview";

export const metadata: Metadata = {
  title: "UI: akce",
  robots: { index: false, follow: false },
};

const VIEWS: ReadonlyArray<PreviewView> = ["list", "overview", "details", "tickets", "settings", "review", "review-ready", "stripe"];
const STRIPE_STATES: ReadonlyArray<AccountUiState> = ["none", "incomplete", "pending", "active", "restricted"];

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

// Náhled obrazovek administrace akcí (fáze 1) s fake daty. `?view=` vybere obrazovku,
// `?tab=` záložku seznamu, `?stripe=` stav karty Stripe. V produkci 404.
export default async function DevEventsPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; tab?: string | string[]; stripe?: string | string[] }>;
}) {
  if (!isDevToolsEnabled()) notFound();
  const sp = await searchParams;
  const view = VIEWS.find((v) => v === first(sp.view)) ?? "list";
  const stripeState = STRIPE_STATES.find((s) => s === first(sp.stripe)) ?? "incomplete";
  const orgs = [{ slug: "demo", name: "Demo Club" }];

  return (
    <AdminShell
      preview
      email="jana.novakova@example.com"
      role="owner"
      nav={{ mode: "org", slug: "demo", role: "owner" }}
      switcher={<OrgSwitcher variant="field" current={orgs[0]!} orgs={orgs} showPlatformLink={false} />}
      compactSwitcher={<OrgSwitcher current={orgs[0]!} orgs={orgs} showPlatformLink={false} />}
    >
      <nav aria-label="Náhledy" className="mb-6 flex flex-wrap gap-2 text-sm">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={`/_dev/ui/events?view=${v}`}
            className="flex min-h-11 items-center rounded-control bg-paper px-4 font-semibold text-accent"
          >
            {v}
          </Link>
        ))}
      </nav>
      <EventsPreview view={view} listTab={parseEventListTab(sp.tab)} stripeState={stripeState} />
    </AdminShell>
  );
}
