import { brand } from "@/lib/config/brand"
import { cn } from "@/lib/utils"

type LogoProps = {
  size?: "sm" | "md"
  /** Varianta pro tmavé pozadí: text v barvě paper, tečka accent-night. */
  onDark?: boolean
  className?: string
}

const sizes = {
  sm: { text: "text-xl", dot: "size-1.5" },
  md: { text: "text-[28px]", dot: "size-2" },
} as const

/** Wordmark z brand.name (malá písmena přes CSS) s akcentovou tečkou jako horním indexem. */
export function Logo({ size = "md", onDark = false, className }: LogoProps) {
  const s = sizes[size]
  return (
    <span
      role="img"
      aria-label={brand.name}
      className={cn(
        "inline-flex items-start gap-0.5 font-display lowercase",
        s.text,
        onDark ? "text-paper" : "text-ink",
        className
      )}
    >
      <span aria-hidden="true">{brand.name}</span>
      <span
        aria-hidden="true"
        className={cn(
          "mt-1 shrink-0 rounded-pill",
          s.dot,
          onDark ? "bg-accent-night" : "bg-accent"
        )}
      />
    </span>
  )
}
