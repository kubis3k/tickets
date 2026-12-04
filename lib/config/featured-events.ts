/**
 * DOČASNÉ: statický seznam doporučených akcí pro úvodní stránku.
 * Nahradí data akcí z DB a admina ve fázi 1–2.
 */
export type FeaturedEvent = {
  slug: string;
  title: string;
  artist: string;
  /** Jen datum `YYYY-MM-DD`, čas zatím neznáme (nezobrazuje se). */
  startsAt: string;
  venue: string;
  address: string;
  city: string;
  poster: string;
  posterAlt: string;
  /** Externí předprodej; null = předprodej se připravuje. */
  ticketsUrl: string | null;
};

export const featuredEvents: ReadonlyArray<FeaturedEvent> = [
  {
    slug: "summer-opening-loudz1",
    title: "Summer Opening — LOUDZ1",
    artist: "LOUDZ1",
    startsAt: "2027-05-21",
    venue: "Letní kino",
    address: "Přemyslova, 430 01 Chomutov",
    city: "Chomutov",
    poster: "/events/summer-opening-loudz1.webp",
    posterAlt: "Plakát Summer Opening — LOUDZ1, Letní kino Chomutov, 21. 5. 2027",
    ticketsUrl: null,
  },
];

/** Hlavní doporučená akce (první v seznamu) nebo null. */
export function pickFeaturedEvent(events: ReadonlyArray<FeaturedEvent> = featuredEvents): FeaturedEvent | null {
  return events[0] ?? null;
}
