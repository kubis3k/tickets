import { safeMultiply } from "@/lib/money/bps";

/**
 * Souhrn záložky Vstupenky: kapacita kategorií proti kapacitě akce a tržba při vyprodání.
 * Jen součty integerů (haléře, kusy); násobení přes `safeMultiply`, žádné zaokrouhlování.
 */

export type SummaryType = { id: string; totalCapacity: number };
export type SummaryWave = {
  id: string;
  ticketTypeId: string;
  price: number;
  capacity: number | null;
  sort: number;
  startsAt: Date;
};

export type TicketSummary = {
  eventCapacity: number;
  categoriesCapacity: number;
  /** kapacita akce minus kapacity kategorií (záporné = přeplněno, zveřejnění to odmítne) */
  unallocated: number;
  /** tržba v haléřích, když se vyprodá celá kapacita kategorií po vlnách v pořadí `sort` */
  maxRevenue: number;
};

function compareWaves(a: SummaryWave, b: SummaryWave): number {
  if (a.sort !== b.sort) return a.sort - b.sort;
  const byStart = a.startsAt.getTime() - b.startsAt.getTime();
  if (byStart !== 0) return byStart;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Tržba jedné kategorie: kapacita se plní vlnami v pořadí `(sort, starts_at, id)`, vlna bez limitu
 * vezme zbytek kapacity kategorie, vlna s limitem nejvýš svůj limit. Kapacita mimo vlny se nepočítá.
 */
export function ticketTypeMaxRevenue(totalCapacity: number, waves: readonly SummaryWave[]): number {
  let remaining = totalCapacity;
  let revenue = 0;
  for (const wave of [...waves].sort(compareWaves)) {
    if (remaining <= 0) break;
    const units = wave.capacity === null ? remaining : Math.min(wave.capacity, remaining);
    revenue += safeMultiply(wave.price, units);
    remaining -= units;
  }
  if (!Number.isSafeInteger(revenue)) throw new RangeError("tržba přesahuje Number.MAX_SAFE_INTEGER");
  return revenue;
}

export function ticketSummary(
  eventCapacity: number,
  types: readonly SummaryType[],
  waves: readonly SummaryWave[],
): TicketSummary {
  let categoriesCapacity = 0;
  let maxRevenue = 0;
  for (const type of types) {
    categoriesCapacity += type.totalCapacity;
    maxRevenue += ticketTypeMaxRevenue(
      type.totalCapacity,
      waves.filter((w) => w.ticketTypeId === type.id),
    );
  }
  if (!Number.isSafeInteger(maxRevenue)) throw new RangeError("tržba přesahuje Number.MAX_SAFE_INTEGER");
  return { eventCapacity, categoriesCapacity, unallocated: eventCapacity - categoriesCapacity, maxRevenue };
}
