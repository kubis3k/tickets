import { ChevronDown } from "lucide-react";
import { cs } from "@/lib/i18n/cs";

/**
 * Filtr akcí: tři „dropdown" spouštěče (Kde / Co / Kdy). Zatím bez funkce, `aria-disabled`;
 * data a filtrování přijdou s katalogem akcí.
 */
export function EventFilterBar() {
  const t = cs.storefront.events;
  const items = [
    { label: t.filterWhere, value: t.anywhere },
    { label: t.filterWhat, value: t.allCategories },
    { label: t.filterWhen, value: t.anytime },
  ];
  return (
    <div
      role="group"
      aria-label={t.filterLabel}
      data-slot="event-filter-bar"
      className="grid gap-1 rounded-[20px] bg-paper p-2 shadow-card sm:grid-cols-3"
    >
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          aria-disabled="true"
          className="flex min-h-16 cursor-default flex-col items-start gap-1 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{it.label}</span>
          <span className="flex w-full items-center justify-between gap-2 font-display text-[22px] font-semibold! text-ink">
            <span className="truncate">{it.value}</span>
            <ChevronDown className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </span>
        </button>
      ))}
    </div>
  );
}
