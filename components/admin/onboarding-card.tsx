import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { OnboardingItem } from "@/lib/orgs/onboarding";
import { cs } from "@/lib/i18n/cs";

const t = cs.onboarding;

/** Checklist pořadatele na Přehledu; po splnění všech kroků ho stránka nevykreslí. */
export function OnboardingCard({ items }: { items: readonly OnboardingItem[] }) {
  const doneCount = items.filter((i) => i.done).length;
  return (
    <section aria-labelledby="onboarding-title" className="rounded-[20px] bg-paper p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="onboarding-title" className="font-display text-2xl text-ink">
          {t.title}
        </h2>
        <p className="text-sm text-muted">
          {t.intro} {doneCount} / {items.length}
        </p>
      </div>
      <ol className="mt-4 divide-y divide-line">
        {items.map((item, index) => (
          <li key={item.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className={
                  item.done
                    ? "grid size-8 shrink-0 place-items-center rounded-pill bg-success-bg text-success-fg"
                    : "grid size-8 shrink-0 place-items-center rounded-pill bg-accent-soft text-sm font-bold text-accent"
                }
              >
                {item.done ? <Check className="size-4" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{t.items[item.key].title}</p>
                <p className="text-xs text-muted">{item.done ? t.done : t.items[item.key].hint}</p>
              </div>
            </div>
            {item.done ? null : (
              <Link href={item.href} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                {t.todo}
                <ArrowRight aria-hidden="true" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
