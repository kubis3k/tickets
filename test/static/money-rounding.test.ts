import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Invariant (CLAUDE.md, PHASE_1): částky jsou integer haléře a zaokrouhlení žije jen v `lib/money`.
 * Ve zdrojácích peněžní logiky (platby, ceny, vlny, promo, inventory, doklady, akce) proto nesmí být
 * `toFixed`, `parseFloat`, `Math.round/ceil/floor/trunc` ani desetinný literál. `Number(...)` převody
 * z SQL (count/sum) jsou povolené, nezaokrouhlují.
 */
const root = process.cwd();
const DIRS = [
  "lib/payments",
  "lib/pricing",
  "lib/promo",
  "lib/inventory",
  "lib/invoices",
  "lib/events",
  "lib/contracts",
  "lib/validation",
  "app/api",
  "app/(admin)/admin/[orgSlug]",
];

function walk(dir: string, out: string[] = []): string[] {
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const files = DIRS.flatMap((d) => walk(join(root, d)));
const FORBIDDEN = /\btoFixed\s*\(|\bparseFloat\s*\(|\bMath\.(round|ceil|floor|trunc)\s*\(/;
/** Desetinný literál typu 0.1 / 1.5 (mimo řetězce a komentáře). */
const DECIMAL_LITERAL = /(?<![\w."'`/-])\d+\.\d+(?![\w."'`/-])/;

function code(line: string): string {
  return line
    .replace(/(["'`])(?:\.|(?!\1).)*\1/g, '""')
    .replace(/\/\/.*$/, "")
    .replace(/\/\*.*?\*\//g, "");
}

describe("zaokrouhlení a float jen v lib/money", () => {
  it("prohledává soubory", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it("žádné toFixed / parseFloat / Math.round|ceil|floor|trunc mimo lib/money", () => {
    const offenders: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (FORBIDDEN.test(code(line))) offenders.push(`${relative(root, file).split("\\").join("/")}:${i + 1}`);
        });
    }
    expect(offenders, `zaokrouhlení mimo lib/money:\n${offenders.join("\n")}`).toEqual([]);
  });

  it("žádný desetinný číselný literál ve zdrojích peněžní logiky", () => {
    const offenders: string[] = [];
    for (const file of files) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (DECIMAL_LITERAL.test(code(line))) offenders.push(`${relative(root, file).split("\\").join("/")}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});
