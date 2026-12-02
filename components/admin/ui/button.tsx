// shadcn/ui new-york-v4 (MIT). Colour classes are bound to the admin's scoped variables (app/admin/admin.css, design.md section 15).

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/components/lib/utils"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,opacity,transform] outline-none focus-visible:border-[color:var(--ring)] focus-visible:ring-[3px] focus-visible:ring-[color:color-mix(in_oklab,var(--ring)_50%,transparent)] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-[color:var(--destructive)] aria-invalid:ring-[color:color-mix(in_oklab,var(--destructive)_20%,transparent)] aria-invalid:ring-[color:color-mix(in_oklab,var(--destructive)_40%,transparent)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-[color:var(--primary)] text-[color:var(--primary-foreground)] hover:bg-[color:color-mix(in_oklab,var(--primary)_90%,transparent)]",
        destructive:
          "bg-[color:var(--destructive)] text-white hover:bg-[color:color-mix(in_oklab,var(--destructive)_90%,transparent)] focus-visible:ring-[color:color-mix(in_oklab,var(--destructive)_20%,transparent)] bg-[color:color-mix(in_oklab,var(--destructive)_60%,transparent)] focus-visible:ring-[color:color-mix(in_oklab,var(--destructive)_40%,transparent)]",
        outline:
          "border bg-[color:var(--background)] shadow-xs hover:bg-[color:var(--accent)] hover:text-[color:var(--accent-foreground)] border-[color:var(--input)] bg-[color:color-mix(in_oklab,var(--input)_30%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--input)_50%,transparent)]",
        secondary:
          "bg-[color:var(--secondary)] text-[color:var(--secondary-foreground)] hover:bg-[color:color-mix(in_oklab,var(--secondary)_80%,transparent)]",
        ghost:
          "hover:bg-[color:var(--accent)] hover:text-[color:var(--accent-foreground)] hover:bg-[color:color-mix(in_oklab,var(--accent)_50%,transparent)]",
        link: "text-[color:var(--primary)] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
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
