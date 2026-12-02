import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/design/contrast";

const root = process.cwd();
const css = readFileSync(join(root, "app", "globals.css"), "utf8");

const TOKENS = [
  "ink",
  "paper",
  "canvas",
  "line",
  "line-strong",
  "muted",
  "muted-2",
  "accent",
  "accent-soft",
  "lime",
  "warn-bg",
  "warn-fg",
  "danger",
  "success",
  "success-bg",
  "success-fg",
] as const;

function rootBlock(): string {
  const m = /:root\s*\{([\s\S]*?)\n\}/.exec(css);
  return m?.[1] ?? "";
}

function hex(token: string): string {
  const m = new RegExp("--" + token + ":[ \\t]*(#[0-9a-fA-F]{6})[ \\t]*;").exec(rootBlock());
  if (!m) throw new Error(`Token --${token} nemá hex hodnotu v :root`);
  return m[1] as string;
}

describe("design tokeny (app/globals.css)", () => {
  it("neobsahuje oklch (shadcn neutral)", () => {
    expect(css).not.toContain("oklch(");
  });

  it("nemá tmavý režim", () => {
    expect(css).not.toMatch(/^\s*\.dark\b/m);
  });

  it.each(TOKENS)("token --%s je v :root jako hex a v @theme", (t) => {
    expect(hex(t)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(css).toContain(`--color-${t}: var(--${t});`);
  });

  it("hodnoty odpovídají DESIGN §2", () => {
    expect(hex("ink").toLowerCase()).toBe("#0b0b12");
    expect(hex("accent").toLowerCase()).toBe("#3d3dff");
    expect(hex("lime").toLowerCase()).toBe("#c6f432");
    expect(hex("success-bg").toLowerCase()).toBe("#e6f8d0");
    expect(hex("success-fg").toLowerCase()).toBe("#2f5a00");
  });

  it("shadcn role jsou namapované na tokeny", () => {
    const block = rootBlock();
    const map: Record<string, string> = {
      background: "paper",
      foreground: "ink",
      primary: "ink",
      "primary-foreground": "paper",
      ring: "accent",
      border: "line",
      input: "line-strong",
      card: "paper",
      "card-foreground": "ink",
      popover: "paper",
      destructive: "danger",
      secondary: "canvas",
    };
    for (const [role, token] of Object.entries(map)) {
      expect(block, role).toContain(`--${role}: var(--${token});`);
    }
  });

  it("deklaruje utilitu font-display", () => {
    expect(css).toMatch(/@utility font-display/);
  });

  // [popředí, pozadí]
  const pairs: ReadonlyArray<readonly [string, string]> = [
    ["ink", "paper"],
    ["ink", "canvas"],
    ["muted", "paper"],
    ["muted", "canvas"],
    ["muted-2", "paper"],
    ["accent", "paper"],
    ["accent", "accent-soft"],
    ["warn-fg", "warn-bg"],
    ["success-fg", "success-bg"],
    ["paper", "ink"],
    ["ink", "lime"],
    ["danger", "paper"],
    ["lime", "ink"],
  ];

  it.each(pairs)("kontrast %s na %s je alespoň 4,5 : 1", (fg, bg) => {
    expect(contrastRatio(hex(fg), hex(bg))).toBeGreaterThanOrEqual(4.5);
  });
});
