import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { EventStatusBadge, type EventStatus } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EVENT_LIST_TABS, type EventListTab } from "@/lib/events/tabs";
import { cs } from "@/lib/i18n/cs";
import { cn } from "@/lib/utils";

export type EventListRow = {
  id: string;
  name: string;
  status: EventStatus;
  /** Datum a čas už naformátované (pražský čas). */
  dateLabel: string;
  /** Název místa a město (např. „Roxy, Praha"); null = místo není zadané. */
  venueLabel?: string | null;
  coverUrl: string | null;
  sold: number;
  capacity: number;
  href: string;
};

const t = cs.eventUi;

/** Podíl prodaných v celých procentech (jen zobrazení progress baru, ne peníze). */
function percent(sold: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return Math.min(100, Math.floor((sold * 100) / capacity));
}

function ListTabs({ active, base }: { active: EventListTab; base: string }) {
  return (
    <nav aria-label={t.list.tabsLabel} className="flex gap-2 overflow-x-auto">
      {EVENT_LIST_TABS.map((key) => (
        <Link
          key={key}
          href={`${base}?tab=${key}`}
          aria-current={active === key ? "page" : undefined}
          className={cn(
            "flex min-h-11 shrink-0 items-center rounded-control px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2",
            active === key ? "bg-accent-soft text-accent" : "text-ink hover:bg-paper",
          )}
        >
          {t.list.tabs[key]}
        </Link>
      ))}
    </nav>
  );
}

function Row({ row }: { row: EventListRow }) {
  const value = percent(row.sold, row.capacity);
  return (
    <li className="relative flex items-center gap-4 rounded-card bg-paper p-4 shadow-card">
      <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-control bg-canvas sm:w-16">
        {row.coverUrl ? (
          // Veřejný bucket Supabase Storage (viz karta plakátu v detailu akce).
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.coverUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span className="flex size-full items-center justify-center p-1 text-center text-[10px] leading-tight text-muted">
            {t.list.noPoster}
          </span>
        )}
      </div>
      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_12rem] sm:items-center">
        <div className="min-w-0 space-y-1">
          <Link
            href={row.href}
            className="block truncate rounded-sm font-display text-xl text-ink outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-accent"
          >
            {row.name}
          </Link>
          <p className="truncate text-sm text-muted">
            {row.venueLabel ? `${row.dateLabel} · ${row.venueLabel}` : row.dateLabel}
          </p>
          <EventStatusBadge status={row.status} />
        </div>
        <div className="space-y-1.5">
          <p className="text-sm text-ink">
            <span className="text-muted">{t.list.sold}: </span>
            <span className="font-semibold">{row.capacity > 0 ? t.list.soldOf(row.sold, row.capacity) : t.list.noCapacity}</span>
          </p>
          <div
            role="progressbar"
            aria-label={t.list.sold}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={value}
            className="h-1.5 w-full overflow-hidden rounded-pill bg-line"
          >
            <div className="h-full rounded-pill bg-accent" style={{ width: `${value}%` }} />
          </div>
        </div>
      </div>
    </li>
  );
}

/** Seznam akcí organizace: záložky Aktivní / Koncepty / Proběhlé, řádek na akci, prázdný stav. */
export function EventsList({
  slug,
  tab,
  rows,
}: {
  slug: string;
  tab: EventListTab;
  rows: readonly EventListRow[];
}) {
  const base = `/admin/${slug}/events`;
  const create = (
    <Link href={`${base}/new`} className={buttonVariants({ variant: "default" })}>
      <Plus aria-hidden="true" />
      {t.createEvent}
    </Link>
  );
  return (
    <main className="space-y-6">
      <PageHeader
        title={cs.admin.nav.events}
        breadcrumbs={[{ label: cs.admin.nav.overview, href: `/admin/${slug}` }, { label: cs.admin.nav.events }]}
        actions={create}
      />
      <ListTabs active={tab} base={base} />
      {rows.length === 0 ? (
        <EmptyState icon={CalendarDays} message={t.list.empty[tab]} action={tab === "past" ? undefined : create} />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <Row key={r.id} row={r} />
          ))}
        </ul>
      )}
    </main>
  );
}
