import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-pill min-h-11 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-danger [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // primární: fialová pilulka s glow (výchozí)
        default: "bg-accent font-bold text-paper shadow-glow hover:bg-accent/90 disabled:bg-line-strong disabled:text-muted disabled:opacity-100 disabled:shadow-none",
        primary: "bg-accent font-bold text-paper shadow-glow hover:bg-accent/90 disabled:bg-line-strong disabled:text-muted disabled:opacity-100 disabled:shadow-none",
        secondary:
          "border border-line-strong bg-paper text-ink hover:bg-canvas",
        // starší název sekundárního tlačítka, zachován kvůli call-sites
        outline: "border border-line-strong bg-paper text-ink hover:bg-canvas",
        // hlavní CTA na tmavé nákupní liště
        cta: "bg-accent font-bold text-paper shadow-glow hover:bg-accent/90",
        ghost: "text-ink hover:bg-canvas",
        link: "text-accent underline-offset-4 hover:underline",
        destructive: "bg-danger font-bold text-paper hover:bg-danger/90",
      },
      size: {
        default: "h-12 px-5 has-[>svg]:px-4",
        sm: "h-11 gap-1.5 px-4 has-[>svg]:px-3",
        lg: "h-14 px-6 text-base has-[>svg]:px-5",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
