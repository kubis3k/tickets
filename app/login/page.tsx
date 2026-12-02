import { redirect } from "next/navigation";
import { LoginErrorAlert } from "@/components/auth/login-error-alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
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
    <main className="bg-canvas flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-8">
      <Logo />
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="font-display text-2xl font-extrabold">
            {cs.auth.loginTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? <LoginErrorAlert code={error} /> : null}
          <LoginForm next={next} />
        </CardContent>
      </Card>
    </main>
  );
}
