import type { LucideIcon } from "lucide-react";

type StatBarProps = {
  items: ReadonlyArray<{ icon: LucideIcon; title: string; text: string }>;
};

/** Karta výhod přesahující spodní hranu hera; sloupce oddělené linkou. */
export function StatBar({ items }: StatBarProps) {
  return (
    <ul className="relative z-10 mx-auto -mt-12 grid w-[calc(100%-2rem)] max-w-[1088px] divide-y divide-line rounded-3xl bg-paper shadow-card md:grid-cols-3 md:divide-x md:divide-y-0">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-center gap-4 p-6">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
          >
            <Icon className="size-5" />
          </span>
          <div>
            <p className="text-base font-semibold text-ink">{title}</p>
            <p className="text-[13px] text-muted">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
