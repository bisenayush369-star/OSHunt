"use client"

// shadcn/ui new-york-v4 (MIT). Colour classes are bound to the admin's scoped variables (app/admin/admin.css, design.md section 15).
import * as React from "react"
import type { VariantProps } from "class-variance-authority"
import { toggleVariants } from "./toggle-variants"
import { cn } from "@/components/lib/utils"
import { Toggle as TogglePrimitive } from "radix-ui"


function Toggle({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle }
