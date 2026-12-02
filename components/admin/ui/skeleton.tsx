// shadcn/ui new-york-v4 (MIT). Colour classes are bound to the admin's scoped variables (app/admin/admin.css, design.md section 15).

import { cn } from "@/components/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-[color:var(--accent)]", className)}
      {...props}
    />
  )
}

export { Skeleton }
