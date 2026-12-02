import { brand } from "@/lib/config/brand"
import { cn } from "@/lib/utils"

type LogoProps = {
  size?: "sm" | "md"
  /** Varianta pro tmavé pozadí: text v barvě paper. */
  onDark?: boolean
  className?: string
}

const sizes = {
  sm: { box: "size-6", text: "text-xl" },
  md: { box: "size-8", text: "text-[28px]" },
} as const

export function Logo({ size = "md", onDark = false, className }: LogoProps) {
  const s = sizes[size]
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg
        viewBox="0 0 28 28"
        className={cn(s.box, "shrink-0")}
        aria-hidden="true"
        focusable="false"
      >
        <rect width="28" height="28" rx="7" className="fill-accent" />
        <path
          d="M14 7.5v12M9 14.5l5 5 5-5"
          fill="none"
          stroke="currentColor"
          className="text-paper"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="22" cy="6" r="2.5" className="fill-lime" />
      </svg>
      <span
        className={cn(
          "font-display font-extrabold",
          s.text,
          onDark ? "text-paper" : "text-ink"
        )}
      >
        {brand.name}
      </span>
    </span>
  )
}
