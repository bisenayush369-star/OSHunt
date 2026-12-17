"use client"

import { useRouter } from "next/navigation"
import { useEffect, useId, useMemo, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent } from "react"
import { CornerDownLeft, Compass, Search } from "lucide-react"
import { ACCOUNT_LINKS, HOW_IT_WORKS, NAV_LINKS, SUPPORT_LINK, type NavItem } from "@/components/site/config"
import { getNavIcon } from "@/components/site/icons"

/**
 * The jump menu (Cmd+K, Ctrl+K or "/"). Every page and tool in one list, each with the line that says when to use it,
 * so nobody has to guess which menu something lives in. Typing also offers to run the text as a Discovery search.
 */

interface Option {
  id: string
  label: string
  desc: string
  group: string
  icon: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean | "true" }>
  href: string
}

const fromItem = (item: NavItem, group: string): Option => ({ id: item.href, label: item.label, desc: item.desc, group, icon: getNavIcon(item.icon), href: item.href })

const STATIC: Option[] = [
  ...NAV_LINKS.map((item) => fromItem(item, "Tools")),
  ...ACCOUNT_LINKS.map((item) => fromItem(item, "Your space")),
  fromItem(HOW_IT_WORKS, "Learn"),
  fromItem(SUPPORT_LINK, "Support"),
]

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)

  const options = useMemo<Option[]>(() => {
    const q = query.trim().toLowerCase()
    if (!q) return STATIC
    const scored = STATIC.map((option) => {
      const label = option.label.toLowerCase()
      const score = label.startsWith(q) ? 3 : label.includes(q) ? 2 : `${option.desc} ${option.group}`.toLowerCase().includes(q) ? 1 : 0
      return { option, score }
    })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
    const found = scored.map((entry) => entry.option)
    const search: Option = {
      id: "ask",
      label: `Search “${query.trim()}” in Discovery`,
      desc: "Turns the sentence into GitHub filters you can see and change.",
      group: "Search",
      icon: Compass,
      href: `/discovery?p=${encodeURIComponent(query.trim())}`,
    }
    // A page whose name matches comes first, so typing "gitl" and Enter goes to GitLense. Anything else is a search.
    return scored.some((entry) => entry.score >= 2) ? [...found, search] : [search, ...found]
  }, [query])

  // Give the input focus, lock the page behind, and hand focus back to whatever opened the menu when it closes.
  // The dialog only exists while open, so its state starts fresh every time and needs no reset.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const t = requestAnimationFrame(() => inputRef.current?.focus())
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      cancelAnimationFrame(t)
      document.body.style.overflow = prev
      opener?.focus?.()
    }
  }, [])

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" })
  }, [active, listId])

  const run = (option: Option | undefined) => {
    if (!option) return
    onClose()
    router.push(option.href)
  }

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((i) => (i + 1) % Math.max(1, options.length))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((i) => (i - 1 + options.length) % Math.max(1, options.length))
    } else if (e.key === "Enter") {
      e.preventDefault()
      run(options[active])
    } else if (e.key === "Escape") {
      e.preventDefault()
      onClose()
    } else if (e.key === "Tab") {
      e.preventDefault() // the input is the only stop in here
    }
  }

  return (
    <div role="presentation" className="fixed inset-0 z-[300] flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-[3px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Jump to" className="w-full max-w-[600px] overflow-hidden rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)] shadow-[0_40px_120px_-30px_rgba(0,0,0,1)]">
        <div className="os-focusrow flex items-center gap-3 border-b border-[color:var(--os-line)] px-4">
          <Search className="size-4 shrink-0 text-[var(--os-mut)]" strokeWidth={1.75} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value.slice(0, 200))
              setActive(0)
            }}
            onKeyDown={onKey}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={options.length ? `${listId}-${active}` : undefined}
            aria-label="Jump to a page, or describe a project to search"
            placeholder="Jump to a page, or describe a project"
            autoComplete="off"
            spellCheck={false}
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-[var(--os-fg)] placeholder:text-[var(--os-mut)] focus:outline-none"
          />
          <span className="os-kbd">Esc</span>
        </div>

        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[min(420px,56vh)] overflow-y-auto overscroll-contain p-2">
          {options.length === 0 ? <li className="px-3 py-8 text-center text-[14px] text-[var(--os-mut)]">Nothing matches. Press Enter to search Discovery.</li> : null}
          {options.map((option, i) => {
            const heading = option.group !== options[i - 1]?.group ? option.group : null
            const Icon = option.icon
            return (
              <li key={option.id} role="presentation">
                {heading ? <p className="os-eyebrow px-3 pb-1 pt-3">{heading}</p> : null}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => run(option)}
                  className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 ${i === active ? "bg-[var(--os-s2)]" : ""}`}
                >
                  <Icon className={`size-4 shrink-0 ${i === active ? "text-[var(--os-ac)]" : "text-[var(--os-mut)]"}`} strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-[var(--os-fg)]">{option.label}</span>
                    <span className="block truncate text-[12.5px] text-[var(--os-mut)]">{option.desc}</span>
                  </span>
                  {i === active ? <CornerDownLeft className="size-4 text-[var(--os-mut)]" strokeWidth={1.75} aria-hidden="true" /> : null}
                </div>
              </li>
            )
          })}
        </ul>

        <div className="flex items-center gap-4 border-t border-[color:var(--os-line)] px-4 py-2.5 text-[12px] text-[var(--os-mut)]">
          <span className="flex items-center gap-1.5">
            <span className="os-kbd">↑</span>
            <span className="os-kbd">↓</span> move
          </span>
          <span className="flex items-center gap-1.5">
            <span className="os-kbd">↵</span> open
          </span>
        </div>
      </div>
    </div>
  )
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <PaletteDialog onClose={onClose} /> : null
}