import { redirect } from "next/navigation";
import { LoginErrorAlert } from "@/components/auth/login-error-alert";
import { Card, CardContent } from "@/components/ui/card";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";
import { parseLoginError } from "@/lib/auth/login-error";
import { safeNext } from "@/lib/auth/redirect";
import { getSessionUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNext(first(params.next));
  const error = parseLoginError(first(params.error));

  // Přesměruje jen uživatele s řádkem v `users` (osiřelá auth session by jinak cyklila).
  if (await getSessionUser()) redirect(next);

  return (
    <main className="bg-canvas flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="font-display flex size-12 items-center justify-center rounded-[14px] bg-accent text-2xl text-paper shadow-glow"
        >
          {brand.name.charAt(0).toLowerCase()}
        </span>
        <h1 className="font-display text-[32px] lowercase text-ink">{cs.auth.loginTitle}</h1>
        <p className="max-w-xs text-[15px] text-muted">{cs.auth.loginSubtitle}</p>
      </div>
      <Card className="w-full max-w-md rounded-[20px] shadow-card-lg">
        <CardContent className="space-y-4">
          {error ? <LoginErrorAlert code={error} /> : null}
          <LoginForm next={next} />
        </CardContent>
      </Card>
    </main>
  );
}
