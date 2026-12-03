import { describe, expect, it } from "vitest";
import { formatPragueLocal, parsePragueLocal } from "./prague";

const iso = (s: string) => parsePragueLocal(s)?.toISOString();

describe("parsePragueLocal", () => {
  it("zimní čas = UTC+1, letní = UTC+2", () => {
    expect(iso("2026-01-15T20:00")).toBe("2026-01-15T19:00:00.000Z");
    expect(iso("2026-07-15T20:00")).toBe("2026-07-15T18:00:00.000Z");
  });

  it("přechod na letní čas (29. 3. 2026): před, neexistující hodina, po", () => {
    expect(iso("2026-03-29T01:59")).toBe("2026-03-29T00:59:00.000Z");
    expect(parsePragueLocal("2026-03-29T02:00")).toBeNull();
    expect(parsePragueLocal("2026-03-29T02:30")).toBeNull();
    expect(iso("2026-03-29T03:00")).toBe("2026-03-29T01:00:00.000Z");
  });

  it("přechod na zimní čas (25. 10. 2026): dvojznačná hodina = první výskyt (letní čas)", () => {
    expect(iso("2026-10-25T01:59")).toBe("2026-10-24T23:59:00.000Z");
    expect(iso("2026-10-25T02:00")).toBe("2026-10-25T00:00:00.000Z");
    expect(iso("2026-10-25T02:30")).toBe("2026-10-25T00:30:00.000Z");
    expect(iso("2026-10-25T03:00")).toBe("2026-10-25T02:00:00.000Z");
  });

  it("den přechodu má 23 a 25 hodin", () => {
    const span = (a: string, b: string) =>
      ((parsePragueLocal(b) as Date).getTime() - (parsePragueLocal(a) as Date).getTime()) / 3_600_000;
    expect(span("2026-03-29T00:00", "2026-03-30T00:00")).toBe(23);
    expect(span("2026-10-25T00:00", "2026-10-26T00:00")).toBe(25);
  });

  it("neplatné vstupy → null", () => {
    for (const bad of [
      "",
      "2026-02-30T10:00",
      "2026-13-01T10:00",
      "2026-04-31T10:00",
      "2026-01-01T24:00",
      "2026-01-01T10:60",
      "2026-01-01 10:00",
      "2026-01-01T10:00:00",
      "26-01-01T10:00",
      "1999-12-31T10:00",
      "2101-01-01T10:00",
      "abc",
    ]) {
      expect(parsePragueLocal(bad), bad).toBeNull();
    }
  });

  it("přestupný rok", () => {
    expect(parsePragueLocal("2028-02-29T12:00")).not.toBeNull();
    expect(parsePragueLocal("2027-02-29T12:00")).toBeNull();
  });
});

describe("formatPragueLocal", () => {
  it("zpětný převod pro datetime-local", () => {
    expect(formatPragueLocal(new Date("2026-07-15T18:00:00.000Z"))).toBe("2026-07-15T20:00");
    expect(formatPragueLocal(new Date("2026-01-15T19:00:00.000Z"))).toBe("2026-01-15T20:00");
    expect(formatPragueLocal(new Date("2026-12-31T23:30:00.000Z"))).toBe("2027-01-01T00:30");
  });

  it("půlnoc je 00:00, ne 24:00", () => {
    expect(formatPragueLocal(new Date("2026-01-14T23:00:00.000Z"))).toBe("2026-01-15T00:00");
  });

  it("round-trip pro každou půlhodinu roku 2026 mimo neexistující hodiny", () => {
    const start = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 365 * 48; i++) {
      const d = new Date(start + i * 30 * 60_000);
      const local = formatPragueLocal(d);
      const back = parsePragueLocal(local);
      expect(back).not.toBeNull();
      // jediná výjimka: druhý výskyt dvojznačné hodiny se vrací na první
      if (back!.getTime() !== d.getTime()) expect(back!.getTime() + 3_600_000).toBe(d.getTime());
    }
  });

  it("neplatné datum vyhodí", () => {
    expect(() => formatPragueLocal(new Date(Number.NaN))).toThrow(RangeError);
  });
});
