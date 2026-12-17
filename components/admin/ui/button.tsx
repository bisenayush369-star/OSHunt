// shadcn/ui new-york-v4 (MIT). Colour classes are bound to the admin's scoped variables (app/admin/admin.css, design.md section 15).

import * as React from "react"
import type { VariantProps } from "class-variance-authority"
import { buttonVariants } from "./button-variants"
import { cn } from "@/components/lib/utils"
import { Slot } from "radix-ui"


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

export { Button }
