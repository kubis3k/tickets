import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, hexToRgb } from "@/lib/design/contrast";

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
  "warn-bg",
  "warn-fg",
  "danger",
  "success",
  "success-bg",
  "success-fg",
  "night",
  "night-surface",
  "night-raised",
  "night-muted",
  "accent-night",
  "hero-from",
  "hero-via",
  "hero-to",
  "poster-from",
  "kpi-tint-1",
  "kpi-tint-2",
  "kpi-tint-3",
  "kpi-tint-4",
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
    expect(hex("ink").toLowerCase()).toBe("#181129");
    expect(hex("canvas").toLowerCase()).toBe("#f7f7fc");
    expect(hex("line").toLowerCase()).toBe("#eceaf4");
    expect(hex("line-strong").toLowerCase()).toBe("#dad6e6");
    expect(hex("muted").toLowerCase()).toBe("#5e5873");
    expect(hex("muted-2").toLowerCase()).toBe("#6e6880");
    expect(hex("accent").toLowerCase()).toBe("#8b00ff");
    expect(hex("accent-soft").toLowerCase()).toBe("#f3e8ff");
    expect(hex("night").toLowerCase()).toBe("#12051f");
    expect(hex("night-surface").toLowerCase()).toBe("#1d0c2e");
    expect(hex("night-raised").toLowerCase()).toBe("#26123a");
    expect(hex("night-muted").toLowerCase()).toBe("#b9b0cc");
    expect(hex("accent-night").toLowerCase()).toBe("#b152ff");
    expect(hex("hero-via").toLowerCase()).toBe("#8b00ff");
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
    ["danger", "paper"],
    ["muted-2", "canvas"],
    ["paper", "accent"],
    ["accent", "canvas"],
    ["accent-night", "night"],
    ["night-muted", "night"],
    ["night-muted", "night-raised"],
    ["paper", "night-raised"],
    ["success", "night"],
    ["paper", "hero-from"],
    ["paper", "hero-via"],
    ["paper", "hero-to"],
    ["paper", "poster-from"],
    // štítek „Vyprodáno" (bílý na danger) a text na plakátu (bílý na night)
    ["paper", "danger"],
    ["paper", "night"],
  ];

  it("bílý text 90 % na plakátovém scrimu (92 % night nad bílou) má kontrast alespoň 4,5 : 1", () => {
    // Nejhorší případ: pod scrimem je čistě bílý plakát. Míchání po kanálech v sRGB (jako color-mix).
    const mix = (a: readonly number[], b: readonly number[], ta: number): string =>
      "#" +
      a
        .map((v, i) => Math.round(v * ta + (b[i] as number) * (1 - ta)))
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("");
    const night = hexToRgb(hex("night"));
    const white = [255, 255, 255] as const;
    const scrim = mix(night, white, 0.92);
    const text = mix(white, hexToRgb(scrim), 0.9);
    expect(contrastRatio(text, scrim)).toBeGreaterThanOrEqual(4.5);
  });

  it("kpi-tint-* se v komponentách nepoužívá pro text", () => {
    const offenders = ["app", "components"]
      .filter((d) => existsSync(join(root, d)))
      .flatMap((d) => walk(join(root, d)))
      .filter((f) => /text-kpi-tint/.test(readFileSync(f, "utf8")))
      .map((f) => relative(root, f).split(sep).join("/"));
    expect(offenders).toEqual([]);
  });

  it.each(pairs)("kontrast %s na %s je alespoň 4,5 : 1", (fg, bg) => {
    expect(contrastRatio(hex(fg), hex(bg))).toBeGreaterThanOrEqual(4.5);
  });
});
const exts = new Set([".ts", ".tsx"]);
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if ([...exts].some((e) => name.endsWith(e)) && !name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

describe("zákaz shadcn šedých rolí a Tailwind šedí v app/ a components/", () => {
  const forbidden: ReadonlyArray<readonly [string, RegExp]> = [
    ["text-muted-foreground", /muted-foreground/],
    ["bg-muted (shadcn)", /\bbg-muted(?![-\w])/],
    ["accent-foreground", /accent-foreground/],
    ["bg-gray/zinc/neutral/slate/stone", /\b(?:bg|text|border|ring|divide|from|to|via)-(?:gray|zinc|neutral|slate|stone)-\d/],
    ["lime (zrušená limetka)", /lime/],
    ["Barlow (zrušené písmo)", /Barlow/],
    ["dark: varianta (tmavý režim až po v1)", /\bdark:/],
  ];
  const files = ["app", "components"]
    .filter((d) => existsSync(join(root, d)))
    .flatMap((d) => walk(join(root, d)));

  it("najde zdrojové soubory", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(forbidden)("%s se nepoužívá", (_label, re) => {
    const offenders = files
      .filter((f) => re.test(readFileSync(f, "utf8")))
      .map((f) => relative(root, f).split(sep).join("/"));
    expect(offenders).toEqual([]);
  });
});
