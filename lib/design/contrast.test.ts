import { describe, expect, it } from "vitest";
import { contrastRatio, hexToRgb, relativeLuminance } from "./contrast";

describe("contrast (WCAG 2.1)", () => {
  it("hexToRgb parsuje 6 i 3 místný zápis", () => {
    expect(hexToRgb("#3D3DFF")).toEqual([61, 61, 255]);
    expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
  });

  it("hexToRgb odmítne neplatný vstup", () => {
    expect(() => hexToRgb("modrá")).toThrow();
  });

  it("relativní luminance bílé = 1, černé = 0", () => {
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 10);
    expect(relativeLuminance("#000000")).toBe(0);
  });

  it("černá/bílá = 21, bílá/bílá = 1", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 10);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBe(1);
  });

  it("je symetrický", () => {
    expect(contrastRatio("#3D3DFF", "#FFFFFF")).toBeCloseTo(contrastRatio("#FFFFFF", "#3D3DFF"), 10);
  });
});
