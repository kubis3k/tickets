import type { ReactNode } from "react";

type SectionHeaderProps = {
  eyebrow: string;
  title: string;
  /** Vpravo zarovnaný pomocný text (od `md`). */
  aside?: ReactNode;
};

export function SectionHeader({ eyebrow, title, aside }: SectionHeaderProps) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-8">
      <div>
        <p className="text-xs font-bold tracking-[0.15em] text-accent uppercase">{eyebrow}</p>
        <h2 className="mt-2 font-display text-[40px] text-ink md:text-5xl">{title}</h2>
      </div>
      {aside ? <p className="max-w-[360px] text-[15px] text-muted md:text-right">{aside}</p> : null}
    </div>
  );
}
