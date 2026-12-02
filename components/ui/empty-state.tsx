import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon?: LucideIcon;
  /** Jedna věta česky. */
  message: string;
  /** Jeden další krok (odkaz nebo tlačítko). */
  action?: ReactNode;
  /** Varianta pro tmavou plochu (scanner). */
  onDark?: boolean;
  className?: string;
};

export function EmptyState({
  icon: Icon,
  message,
  action,
  onDark = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center gap-4 rounded-card border border-dashed px-6 py-12 text-center",
        onDark
          ? "border-night-muted/40 bg-transparent text-paper"
          : "border-line-strong bg-paper text-ink",
        className,
      )}
    >
      {Icon ? (
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-pill",
            onDark ? "bg-night-raised text-accent-night" : "bg-accent-soft text-accent",
          )}
        >
          <Icon className="size-6" aria-hidden="true" />
        </span>
      ) : null}
      <p className="max-w-sm text-base">{message}</p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
