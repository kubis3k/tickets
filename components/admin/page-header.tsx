import Link from "next/link";
import type { ReactNode } from "react";
import { cs } from "@/lib/i18n/cs";

export type Breadcrumb = { label: string; href?: string };

/**
 * Hlavička stránky adminu: velký nadpis, drobečková navigace (předchozí = odkaz v accent,
 * aktuální = muted), vpravo slot pro akce. `subtitle` nahrazuje drobečky (např. Přehled).
 */
export function PageHeader({
  title,
  breadcrumbs,
  subtitle,
  actions,
}: {
  title: string;
  breadcrumbs?: ReadonlyArray<Breadcrumb>;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 space-y-2">
        <h1 className="font-display text-[32px] sm:text-4xl">{title}</h1>
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label={cs.admin.breadcrumbLabel}>
            <ol className="flex flex-wrap items-center gap-2 text-sm">
              {breadcrumbs.map((b, i) => (
                <li key={`${i}-${b.label}`} className="flex items-center gap-2">
                  {i > 0 ? (
                    <span aria-hidden="true" className="text-muted">
                      •
                    </span>
                  ) : null}
                  {b.href ? (
                    <Link
                      href={b.href}
                      className="rounded-sm font-medium text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      {b.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-muted">
                      {b.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {subtitle}
      </div>
      {actions ? <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto">{actions}</div> : null}
    </div>
  );
}
