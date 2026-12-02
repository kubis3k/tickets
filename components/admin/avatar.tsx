import { avatarInitial } from "@/lib/admin/user-display";
import { cn } from "@/lib/utils";

/** Kulatý avatar s písmenem (dekorativní, jméno je vždy vedle nebo v aria-label rodiče). */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-pill bg-accent text-base font-semibold text-paper",
        className,
      )}
    >
      {avatarInitial(name)}
    </span>
  );
}
