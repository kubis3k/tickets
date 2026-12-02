import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseLegalDoc } from "@/lib/legal/load";
import { CUSTOMER_TERMS_VERSION, customerTermsVersionLabel } from "./terms";

const doc = (f: string) =>
  parseLegalDoc(readFileSync(join(process.cwd(), "docs/legal", f), "utf8"));

describe("verze souhlasu při registraci", () => {
  it("odpovídá verzím VOP a zásad v docs/legal", () => {
    expect(doc("01_VOP_ZAKAZNICI.md").version).toBe(CUSTOMER_TERMS_VERSION.vop);
    expect(doc("04_ZASADY_OU.md").version).toBe(CUSTOMER_TERMS_VERSION.privacy);
    expect(customerTermsVersionLabel()).toBe("vop-0.1+privacy-0.1");
  });
});
