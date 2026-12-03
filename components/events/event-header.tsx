import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { EventStatusBadge, type EventStatus } from "@/components/ui/badge";
import { EVENT_DETAIL_TABS, type EventDetailTab } from "@/lib/events/tabs";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

const t = cs.eventUi;

/** Hlavička detailu akce: název, odznak stavu, „datum · místo" a odkazy záložek (`?tab=`). */
export function EventHeader({
  slug,
  name,
  status,
  summary,
  tab,
  tabHref,
}: {
  slug: string;
  name: string;
  status: EventStatus;
  summary: string;
  tab: EventDetailTab;
  /** Odkaz záložky; stránka akce `?tab=x`, náhled jiný. */
  tabHref: (tab: EventDetailTab) => string;
}) {
  return (
    <div className="space-y-5">
      <PageHeader
        title={name}
        breadcrumbs={[
          { label: cs.admin.nav.events, href: `/admin/${slug}/events` },
          { label: name },
        ]}
        subtitle={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
            <EventStatusBadge status={status} />
            <span>{summary}</span>
          </div>
        }
      />
      <nav aria-label={t.tabs.label} className="flex gap-2 overflow-x-auto">
        {EVENT_DETAIL_TABS.map((def) => (
          <Link
            key={def.key}
            href={tabHref(def.key)}
            aria-current={tab === def.key ? "page" : undefined}
            className={cn(
              "flex min-h-11 shrink-0 items-center rounded-control px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
              tab === def.key ? "bg-accent-soft text-accent" : "text-ink hover:bg-paper",
            )}
          >
            {t.tabs[def.key]}
          </Link>
        ))}
      </nav>
    </div>
  );
}
