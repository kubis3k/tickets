import { NextResponse } from "next/server";
import { requireCustomerOrNull } from "@/lib/auth/guards";
import { customerStatePayload } from "@/lib/customers/header";

export const dynamic = "force-dynamic";

/**
 * Stav účtu pro hlavičku storefrontu: jen `{ account: { name, email } | null }`.
 * Účet je jen se zákaznickým profilem (člen týmu bez `customers` → null). Jen zobrazení.
 */
export async function GET(): Promise<NextResponse> {
  const customer = await requireCustomerOrNull();
  return NextResponse.json(customerStatePayload(customer), {
    headers: { "Cache-Control": "no-store, private" },
  });
}
