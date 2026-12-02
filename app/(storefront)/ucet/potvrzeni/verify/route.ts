import { NextResponse, type NextRequest } from "next/server";
import { getClientEnv } from "@/lib/config/env.client";
import { CUSTOMER_LOGIN, CUSTOMER_NEW_PASSWORD } from "@/lib/customers/paths";
import { getCustomerAuthService } from "@/lib/customers/service";
import { customerVerifySchema } from "@/lib/validation/customer-auth";

const EXPIRED = `${CUSTOMER_LOGIN}?error=expired`;

function redirectTo(path: string): NextResponse {
  // 303: po POSTu prohlížeč pokračuje GET-em
  return NextResponse.redirect(new URL(path, getClientEnv().NEXT_PUBLIC_APP_URL), 303);
}

// public: potvrzení odkazu z e-mailu zákazníka (registrace / obnova hesla), před přihlášením
export async function POST(request: NextRequest): Promise<NextResponse> {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (
    origin === null ||
    origin !== new URL(getClientEnv().NEXT_PUBLIC_APP_URL).origin ||
    (fetchSite !== null && fetchSite !== "same-origin")
  ) {
    // Žádné verifyOtp, žádná session (login CSRF).
    return redirectTo(EXPIRED);
  }

  const form = await request.formData();
  const parsed = customerVerifySchema.safeParse({
    token_hash: form.get("token_hash") ?? undefined,
    type: form.get("type") ?? undefined,
    next: form.get("next") || undefined,
  });
  if (!parsed.success) return redirectTo(EXPIRED);

  // Nikdy signOut: člen týmu se zákaznickým účtem má jednu session pro obojí.
  const result = await getCustomerAuthService().completeVerify(
    parsed.data.token_hash,
    parsed.data.type,
  );
  if (!result.ok) return redirectTo(EXPIRED);
  // Registrace zakládá účet s náhodným heslem: po potvrzení schránky si ho zákazník vytvoří.
  // `?prvni=1` mění jen texty stránky (žádný stav účtu se z URL neodvozuje).
  return redirectTo(
    result.type === "recovery" ? CUSTOMER_NEW_PASSWORD : `${CUSTOMER_NEW_PASSWORD}?prvni=1`,
  );
}
