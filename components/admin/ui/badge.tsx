// shadcn/ui new-york-v4 (MIT). Colour classes are bound to the admin's scoped variables (app/admin/admin.css, design.md section 15).

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/components/lib/utils"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:border-[color:var(--ring)] focus-visible:ring-[3px] focus-visible:ring-[color:color-mix(in_oklab,var(--ring)_50%,transparent)] aria-invalid:border-[color:var(--destructive)] aria-invalid:ring-[color:color-mix(in_oklab,var(--destructive)_20%,transparent)] aria-invalid:ring-[color:color-mix(in_oklab,var(--destructive)_40%,transparent)] [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-[color:var(--primary)] text-[color:var(--primary-foreground)] [a&]:hover:bg-[color:color-mix(in_oklab,var(--primary)_90%,transparent)]",
        secondary:
          "bg-[color:var(--secondary)] text-[color:var(--secondary-foreground)] [a&]:hover:bg-[color:color-mix(in_oklab,var(--secondary)_90%,transparent)]",
        destructive:
          "bg-[color:var(--destructive)] text-white focus-visible:ring-[color:color-mix(in_oklab,var(--destructive)_20%,transparent)] bg-[color:color-mix(in_oklab,var(--destructive)_60%,transparent)] focus-visible:ring-[color:color-mix(in_oklab,var(--destructive)_40%,transparent)] [a&]:hover:bg-[color:color-mix(in_oklab,var(--destructive)_90%,transparent)]",
        outline:
          "border-[color:var(--border)] text-[color:var(--foreground)] [a&]:hover:bg-[color:var(--accent)] [a&]:hover:text-[color:var(--accent-foreground)]",
        ghost: "[a&]:hover:bg-[color:var(--accent)] [a&]:hover:text-[color:var(--accent-foreground)]",
        link: "text-[color:var(--primary)] underline-offset-4 [a&]:hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
