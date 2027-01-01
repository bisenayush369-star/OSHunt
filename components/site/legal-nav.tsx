"use client"

import { useEffect, useState } from "react"

export interface LegalNavItem {
  id: string
  title: string
}

/**
 * The "On this page" list for the legal pages. It marks the section you are reading as you scroll.
 * Without JavaScript it is still a plain list of links to the sections.
 */
export function LegalNav({ items }: { items: LegalNavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "")

  useEffect(() => {
    let fromHash: string | null = null
    try {
      fromHash = decodeURIComponent(window.location.hash.slice(1))
    } catch {
      // Ignore a malformed hash instead of letting URIError break the effect.
    }
    if (fromHash && items.some((item) => item.id === fromHash)) setActive(fromHash)

    const sections = items.map((item) => document.getElementById(item.id)).filter((el): el is HTMLElement => el !== null)
    if (sections.length === 0 || typeof IntersectionObserver === "undefined") return

    // A section counts as "being read" while it is in the top third of the screen, below the navbar.
    const inView = new Map<string, number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inView.set(entry.target.id, entry.boundingClientRect.top)
          else inView.delete(entry.target.id)
        }
        if (inView.size === 0) return
        const [first] = [...inView.entries()].sort((a, b) => a[1] - b[1])
        setActive(first[0])
      },
      { rootMargin: "-96px 0px -66% 0px", threshold: 0 },
    )
    for (const section of sections) observer.observe(section)
    return () => observer.disconnect()
  }, [items])

  return (
    <nav aria-label="On this page">
      <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-[var(--os-mut)]">On this page</p>
      <ol className="mt-3 space-y-0.5 border-l border-[color:var(--os-line2)]">
        {items.map((item, index) => {
          const current = item.id === active
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={current ? "location" : undefined}
                onClick={() => setActive(item.id)}
                className={`os-focus -ml-px flex touch-manipulation gap-2.5 border-l py-1.5 pl-3 pr-2 text-[13px] leading-[1.45] transition-colors duration-150 [-webkit-tap-highlight-color:transparent] ${
                  current
                    ? "border-[color:var(--os-ac)] text-[var(--os-fg)]"
                    : "border-transparent text-[var(--os-mut)] hover:text-[var(--os-fg)]"
                }`}
              >
                <span aria-hidden="true" className="w-5 shrink-0 tabular-nums text-[var(--os-mut)] opacity-70">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">{item.title}</span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}