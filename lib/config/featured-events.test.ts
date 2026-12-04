import { describe, expect, it } from "vitest";
import { featuredEvents, pickFeaturedEvent, type FeaturedEvent } from "./featured-events";

describe("pickFeaturedEvent", () => {
  it("bez akcí vrací null (původní hero a prázdný stav)", () => {
    expect(pickFeaturedEvent([])).toBeNull();
  });
  it("vrací první akci", () => {
    expect(pickFeaturedEvent()?.slug).toBe("summer-opening-loudz1");
  });
  it("konfigurace je platná: datum bez času, plakát ve /events, alt vyplněný", () => {
    for (const e of featuredEvents as ReadonlyArray<FeaturedEvent>) {
      expect(e.startsAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.poster.startsWith("/events/")).toBe(true);
      expect(e.posterAlt.length).toBeGreaterThan(0);
    }
  });
});
