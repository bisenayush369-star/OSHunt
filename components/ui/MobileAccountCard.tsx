"use client"

import { LogOut } from "lucide-react"
import type { ReactNode } from "react"

type MobileAccountCardProps = {
  avatar: ReactNode
  name: string
  email?: string | null
  onSignOut: () => void
  variant: "home" | "app"
}

const styles = {
  home: {
    card: "os-nav-card",
    row: "os-nav-card-who",
    details: "os-nav-txt",
    name: "os-nav-name",
    email: "os-nav-mail",
    button: "os-nav-btn os-nav-btn--line os-nav-btn--md",
  },
  app: {
    card: "rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)] p-3",
    row: "flex items-center gap-3",
    details: "min-w-0",
    name: "truncate text-[14px] font-semibold text-[var(--os-fg)]",
    email: "truncate text-[12.5px] text-[var(--os-mut)]",
    button: "os-btn os-btn-line mt-3 w-full",
  },
} as const

export function MobileAccountCard({ avatar, name, email, onSignOut, variant }: MobileAccountCardProps) {
  const style = styles[variant]

  return (
    <div className={style.card}>
      <div className={style.row}>
        {avatar}
        <div className={style.details}>
          <p className={style.name}>{name}</p>
          {email ? <p className={style.email}>{email}</p> : null}
        </div>
      </div>
      <button type="button" onClick={onSignOut} className={style.button}>
        <LogOut aria-hidden="true" />
        Sign out
      </button>
    </div>
  )
}
