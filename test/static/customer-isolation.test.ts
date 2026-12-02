import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Izolace zákaznického účtu od týmu:
 * - zákaznická část (app/(storefront)/ucet/**, components/customer/**) z lib/auth/guards
 *   importuje jen `requireCustomer` / `requireCustomerSession`, nikdy týmové guardy;
 * - týmová část (app/(admin)/**, app/(scanner)/**, app/admin, app/scan, app/login) nikdy
 *   nepoužívá `requireCustomer` ani zákaznickou službu.
 */
const root = process.cwd();
const rel = (f: string) => relative(root, f).split("\\").join("/");

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

/** Jména importovaná z lib/auth/guards (jakýmkoli zápisem cesty). */
function guardImports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const names: string[] = [];
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    if (!/(^|\/)auth\/guards$/.test(st.moduleSpecifier.text)) continue;
    const b = st.importClause?.namedBindings;
    if (b && ts.isNamedImports(b)) {
      for (const el of b.elements) names.push((el.propertyName ?? el.name).text);
    } else {
      names.push("*");
    }
  }
  return names;
}

const customerFiles = [
  ...walk(join(root, "app", "(storefront)", "ucet")),
  ...walk(join(root, "components", "customer")),
];
const teamFiles = [
  "app/(admin)",
  "app/(scanner)",
  "app/admin",
  "app/scan",
  "app/login",
  "app/invite",
  "app/auth",
  "components/admin",
  "components/org-admin",
  "components/platform",
  "components/scanner",
].flatMap((d) => walk(join(root, d)));

describe("izolace zákaznického účtu a týmu", () => {
  it("prohledává obě části", () => {
    expect(customerFiles.length).toBeGreaterThan(5);
    expect(teamFiles.length).toBeGreaterThan(5);
  });

  it("zákaznická část z guards importuje jen requireCustomer / requireCustomerSession", () => {
    const bad = customerFiles.flatMap((f) =>
      guardImports(f)
        .filter(
          (n) =>
            n !== "requireCustomer" &&
            n !== "requireCustomerOrNull" &&
            n !== "requireCustomerSession",
        )
        .map((n) => `${rel(f)}: ${n}`),
    );
    expect(bad).toEqual([]);
  });

  it("týmová část nepoužívá requireCustomer ani zákaznickou službu", () => {
    const bad = teamFiles
      .filter((f) =>
        /requireCustomer|@\/lib\/customers\/(service|auth-service)/.test(readFileSync(f, "utf8")),
      )
      .map(rel);
    expect(bad).toEqual([]);
  });

  it("zákaznická část nevolá týmové session/repo helpery přímo", () => {
    const bad = customerFiles
      .filter((f) =>
        /getSessionUser|requireAuthenticated|requireOrgRole|requirePlatformAdmin/.test(
          readFileSync(f, "utf8"),
        ),
      )
      .map(rel);
    expect(bad).toEqual([]);
  });
});
