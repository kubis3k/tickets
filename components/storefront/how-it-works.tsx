import type { LucideIcon } from "lucide-react";

type HowItWorksProps = {
  eyebrow: string;
  title: string;
  steps: ReadonlyArray<{ icon: LucideIcon; title: string; text: string }>;
};

/** Panel „Jak to funguje": tři očíslované kroky na bílých kartách. */
export function HowItWorks({ eyebrow, title, steps }: HowItWorksProps) {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-4 pb-16">
      <div className="rounded-[32px] bg-canvas px-4 py-10 sm:px-8 md:p-16">
        <div className="text-center">
          <p className="text-xs font-bold tracking-[0.15em] text-accent uppercase">{eyebrow}</p>
          <h2 className="mx-auto mt-2 max-w-2xl font-display text-[32px] text-ink md:text-[40px]">
            {title}
          </h2>
        </div>
        <ol className="mt-10 grid gap-4 md:grid-cols-3 md:gap-6">
          {steps.map(({ icon: Icon, title: stepTitle, text }, i) => (
            <li key={stepTitle} className="rounded-[20px] bg-paper p-6 shadow-card">
              <span
                aria-hidden="true"
                className="flex size-11 items-center justify-center rounded-full bg-accent text-paper"
              >
                <Icon className="size-5" />
              </span>
              <p className="mt-5 text-xs font-bold text-accent">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-1 font-display text-xl text-ink">{stepTitle}</h3>
              <p className="mt-2 text-[15px] text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
