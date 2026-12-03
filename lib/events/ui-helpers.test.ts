import { describe, expect, it } from "vitest";
import { orgOnboarding } from "@/lib/orgs/onboarding";
import { formatPragueDateTime } from "@/lib/time/format";
import { eventBadgeStatus } from "./status";
import { parseEventListTab, parseEventTab } from "./tabs";

const NOW = new Date("2027-03-01T12:00:00Z");
const FUTURE = new Date("2027-04-01T12:00:00Z");
const PAST = new Date("2027-02-01T12:00:00Z");

describe("eventBadgeStatus", () => {
  it("koncept a zrušeno se nemění", () => {
    expect(eventBadgeStatus("draft", FUTURE, null, NOW)).toBe("draft");
    expect(eventBadgeStatus("cancelled", PAST, null, NOW)).toBe("cancelled");
  });

  it("zveřejněná budoucí akce je v prodeji, vyprodaná zůstane vyprodaná", () => {
    expect(eventBadgeStatus("published", FUTURE, null, NOW)).toBe("on_sale");
    expect(eventBadgeStatus("sold_out", FUTURE, FUTURE, NOW)).toBe("sold_out");
  });

  it("zveřejněná akce po konci (nebo po začátku bez konce) je Proběhlo", () => {
    expect(eventBadgeStatus("published", PAST, null, NOW)).toBe("past");
    expect(eventBadgeStatus("published", PAST, FUTURE, NOW)).toBe("on_sale");
    expect(eventBadgeStatus("ended", PAST, PAST, NOW)).toBe("past");
  });
});

describe("parseEventTab / parseEventListTab", () => {
  it("známé hodnoty projdou, neznámé → výchozí", () => {
    expect(parseEventTab("tickets")).toBe("tickets");
    expect(parseEventTab(["review", "x"])).toBe("review");
    expect(parseEventTab("hack")).toBe("details");
    expect(parseEventTab(undefined)).toBe("details");
    expect(parseEventListTab("drafts")).toBe("drafts");
    expect(parseEventListTab("x")).toBe("active");
  });
});

describe("formatPragueDateTime", () => {
  it("zimní i letní čas v pražském pásmu", () => {
    expect(formatPragueDateTime(new Date("2026-12-12T20:00:00Z"))).toBe("so 12. 12. 2026 · 21:00");
    expect(formatPragueDateTime(new Date("2026-07-11T19:00:00Z"))).toBe("so 11. 7. 2026 · 21:00");
  });
});

describe("orgOnboarding", () => {
  const org = {
    slug: "demo",
    stripeChargesEnabled: false,
    legalName: "Demo s.r.o.",
    ico: "12345678",
    street: "Ulice 1",
    city: "Praha",
    zip: "11000",
    invoicePrefix: "DEMO",
  };

  it("pořadí položek a odkazy", () => {
    const items = orgOnboarding({ org, contractsAccepted: false, eventCount: 0 });
    expect(items.map((i) => i.key)).toEqual(["billing", "stripe", "contracts", "first_event"]);
    expect(items.map((i) => i.href)).toEqual([
      "/admin/demo/settings",
      "/admin/demo/settings/payments",
      "/admin/demo/settings/contracts",
      "/admin/demo/events/new",
    ]);
    expect(items.map((i) => i.done)).toEqual([true, false, false, false]);
  });

  it("chybějící část fakturačních údajů = nesplněno, prázdné mezery se nepočítají", () => {
    expect(orgOnboarding({ org: { ...org, ico: null }, contractsAccepted: true, eventCount: 1 })[0]?.done).toBe(false);
    expect(orgOnboarding({ org: { ...org, zip: "  " }, contractsAccepted: true, eventCount: 1 })[0]?.done).toBe(false);
  });

  it("vše hotovo", () => {
    const items = orgOnboarding({ org: { ...org, stripeChargesEnabled: true }, contractsAccepted: true, eventCount: 2 });
    expect(items.every((i) => i.done)).toBe(true);
  });
});
