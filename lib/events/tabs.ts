/**
 * Záložky detailu akce (`?tab=`). Obsah mají jen první čtyři (F1), ostatní ukazují prázdný stav
 * s fází, ve které přijdou. Odkazy z `publishChecklist` mířily na `tab=tickets` a `tab=details`.
 */

export type EventDetailTab = "details" | "tickets" | "settings" | "review" | "orders" | "checkin" | "stats";

export type EventTabDef = { key: EventDetailTab; phase: number | null };

export const EVENT_DETAIL_TABS: readonly EventTabDef[] = [
  { key: "details", phase: null },
  { key: "tickets", phase: null },
  { key: "settings", phase: null },
  { key: "review", phase: null },
  { key: "orders", phase: 2 },
  { key: "checkin", phase: 4 },
  { key: "stats", phase: 6 },
];

export const DEFAULT_EVENT_TAB: EventDetailTab = "details";

/** Neznámá hodnota (i pole z `searchParams`) → výchozí záložka. */
export function parseEventTab(value: string | string[] | undefined): EventDetailTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return EVENT_DETAIL_TABS.find((t) => t.key === raw)?.key ?? DEFAULT_EVENT_TAB;
}

export type EventListTab = "active" | "drafts" | "past";
export const EVENT_LIST_TABS: readonly EventListTab[] = ["active", "drafts", "past"];

export function parseEventListTab(value: string | string[] | undefined): EventListTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return EVENT_LIST_TABS.find((t) => t === raw) ?? "active";
}
