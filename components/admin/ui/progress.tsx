"use client"

// shadcn/ui new-york-v4 (MIT). Colour classes are bound to the admin's scoped variables (app/admin/admin.css, design.md section 15).
import * as React from "react"
import { cn } from "@/components/lib/utils"
import { Progress as ProgressPrimitive } from "radix-ui"

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--primary)_20%,transparent)]",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className="h-full w-full flex-1 bg-[color:var(--primary)] transition-[color,background-color,border-color,box-shadow,opacity,transform]"
        style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
