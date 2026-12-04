import { describe, expect, it } from "vitest";
import { formatEventDate } from "./event-date";

describe("formatEventDate", () => {
  it("formátuje datum česky se dnem v týdnu", () => {
    expect(formatEventDate("2027-05-21")).toBe("pá 21. 5. 2027");
    expect(formatEventDate("2027-01-03")).toBe("ne 3. 1. 2027");
  });
  it("odmítne neplatný vstup", () => {
    expect(() => formatEventDate("21. 5. 2027")).toThrow();
    expect(() => formatEventDate("2027-13-45")).toThrow();
  });
});
