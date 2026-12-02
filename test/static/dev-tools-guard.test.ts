import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const devRoot = join(process.cwd(), "app", "%5Fdev");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe("/_dev stránky jsou v produkci 404", () => {
  const files = walk(devRoot);
  const pages = files.filter((f) => /(page|route)\.tsx?$/.test(f));

  it("existuje alespoň jedna dev stránka", () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it.each(pages)("%s začíná kontrolou isDevToolsEnabled → notFound", (file) => {
    const src = readFileSync(file, "utf8");
    expect(src).toMatch(/isDevToolsEnabled\(\)/);
    expect(src).toMatch(/if \(!isDevToolsEnabled\(\)\) notFound\(\)/);
  });

  it("dev stránky nemají route handler (API) bez guardu", () => {
    expect(files.filter((f) => /route\.tsx?$/.test(f))).toEqual([]);
  });
});
