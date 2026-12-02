import { describe, expect, it } from "vitest";
import { cs } from "@/lib/i18n/cs";
import { displayOperatorValue } from "./operator";

describe("displayOperatorValue", () => {
  it("null a prázdný řetězec → Bude doplněno", () => {
    expect(displayOperatorValue(null)).toBe(cs.operator.toBeFilled);
    expect(displayOperatorValue("  ")).toBe(cs.operator.toBeFilled);
  });
  it("vyplněná hodnota projde beze změny", () => {
    expect(displayOperatorValue("12345678")).toBe("12345678");
  });
});
