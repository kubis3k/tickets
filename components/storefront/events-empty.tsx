import Link from "next/link";
import { Ticket } from "lucide-react";

type EventsEmptyProps = {
  title: string;
  text: string;
  action?: { label: string; href: string };
};

/** Prázdný stav programu: bílá karta se stínem, obrysová ikona vstupenky. */
export function EventsEmpty({ title, text, action }: EventsEmptyProps) {
  return (
    <div className="flex flex-col items-center rounded-[20px] bg-paper px-6 py-14 text-center shadow-card">
      <Ticket aria-hidden="true" className="size-10 text-muted-2" strokeWidth={1.5} />
      <p className="mt-4 text-base font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
      {action ? (
        <Link
          href={action.href}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
        >
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
