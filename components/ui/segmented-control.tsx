"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

export type SegmentOption = { value: string; label: string }

/**
 * Segmentový přepínač (pilulky v rámečku, aktivní = canvas + 600). Zatím jen klientský stav,
 * data se podle něj nefiltrují. Přístupné jako radiogroup se šipkami.
 */
export function SegmentedControl({
  options,
  defaultValue,
  label,
  size = "md",
  className,
}: {
  options: ReadonlyArray<SegmentOption>
  defaultValue?: string
  /** aria-label skupiny. */
  label: string
  size?: "sm" | "md"
  className?: string
}) {
  const [value, setValue] = useState(defaultValue ?? options[0]?.value ?? "")

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
    if (dir === 0) return
    e.preventDefault()
    const next = options[(index + dir + options.length) % options.length]
    if (!next) return
    setValue(next.value)
    const sibling = e.currentTarget.parentElement?.children[
      (index + dir + options.length) % options.length
    ] as HTMLElement | undefined
    sibling?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-slot="segmented-control"
      className={cn(
        "inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-pill border border-line-strong bg-paper p-1",
        className
      )}
    >
      {options.map((o, i) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => setValue(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "shrink-0 rounded-pill whitespace-nowrap text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent",
              size === "md" ? "min-h-9 px-2.5 text-[13px] sm:px-4 sm:text-sm" : "min-h-8 px-3 text-[13px]",
              active ? "bg-canvas font-semibold" : "font-medium hover:bg-canvas/60"
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
