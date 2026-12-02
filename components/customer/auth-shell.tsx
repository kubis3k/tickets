import Link from "next/link";
import type { ReactNode } from "react";
import { UserRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export const customerLinkClass =
  "inline-flex min-h-11 items-center font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-accent";

/** Obrazovky účtu podle DESIGN „Přihlášení": centrovaný blok, ikona 48, nadpis display, karta. */
export function CustomerAuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: { text: string; href: string; link: string };
}) {
  return (
    <section className="flex flex-col items-center gap-8 bg-canvas px-4 py-12">
      <div className="flex flex-col items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-[14px] bg-accent text-paper shadow-glow"
        >
          <UserRound className="size-6" />
        </span>
        <h1 className="font-display text-[32px] text-ink lowercase">{title}</h1>
        {subtitle ? <p className="max-w-xs text-[15px] text-muted">{subtitle}</p> : null}
      </div>
      <Card className="w-full max-w-md rounded-[20px] shadow-card-lg">
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
      {footer ? (
        <p className="text-center text-sm text-muted">
          {footer.text}{" "}
          <Link href={footer.href} className={customerLinkClass}>
            {footer.link}
          </Link>
        </p>
      ) : null}
    </section>
  );
}
