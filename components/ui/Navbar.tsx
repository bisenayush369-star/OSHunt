"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject, type SetStateAction } from "react"
import { ChevronDown, Coffee, LogOut, Menu, Search, X } from "lucide-react"
import "@/components/site/site.css"
import { BMC_URL, MORE_LINKS, NAV_GROUPS, PRIMARY_LINKS, isActive, type NavItem } from "@/components/site/config"
import { getNavIcon } from "@/components/site/icons"
import { SiteFonts } from "@/components/site/fonts"
import { CommandPalette } from "@/components/site/palette"
import { loadMe, type Me } from "@/components/site/session"

/**
 * The one navbar for every page. `@/components/ui/Navbar` and `@/components/ui/HomeNav` both resolve to it, so no page
 * has to change. The four tools are on the bar itself; everything else is under More and in the jump menu (Cmd+K),
 * where each entry says in one line when to use it. Fixed at 64px, the height pages already leave for it.
 */

function initials(me: NonNullable<Me>) {
  const source = (me.name || me.email || "?").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase()
}

function Avatar({ me, size = 28 }: { me: NonNullable<Me>; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (me.image && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={me.image}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="shrink-0 rounded-md bg-[var(--os-s3)] object-cover"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-md bg-[var(--os-s3)] font-semibold text-[var(--os-body)]" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials(me)}
    </span>
  )
}

function MenuRow({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = getNavIcon(item.icon)
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`os-focus group flex items-start gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-[var(--os-s2)] ${active ? "bg-[var(--os-s2)]" : ""}`}
    >
      <Icon className={`mt-0.5 size-4 shrink-0 transition-colors ${active ? "text-[var(--os-ac)]" : "text-[var(--os-mut)] group-hover:text-[var(--os-fg)]"}`} strokeWidth={1.75} aria-hidden={true} />
      <span className="min-w-0">
        <span className="block text-[14px] font-medium leading-5 text-[var(--os-fg)]">{item.label}</span>
        <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[var(--os-mut)]">{item.desc}</span>
      </span>
    </Link>
  )
}

function SupportButton({ className = "" }: { className?: string }) {
  return (
    <a href={BMC_URL} target="_blank" rel="noopener noreferrer" data-target className={`os-btn os-btn-line os-btn-sm ${className}`}>
      <Coffee aria-hidden="true" />
      <span className="hidden xl:inline">Buy me a coffee</span>
      <span className="xl:hidden">Support</span>
    </a>
  )
}

type MenuId = "more" | "account"
type Hover = { open: (id: MenuId, e: ReactPointerEvent) => void; close: (e: ReactPointerEvent) => void }
type Pathname = ReturnType<typeof usePathname>

// ── Small hooks, so the component below reads as layout ──────────────────────

function useMe() {
  const [me, setMe] = useState<Me | undefined>(undefined)
  useEffect(() => {
    let live = true
    loadMe().then((value) => live && setMe(value))
    return () => {
      live = false
    }
  }, [])
  return me
}

const noSubscribe = () => () => {}

// The server cannot know the platform, so it renders "Ctrl" and the browser swaps in "⌘" on a Mac without a hydration mismatch.
function useModKey() {
  return useSyncExternalStore(
    noSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "Ctrl"
  )
}

function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])
  return scrolled
}

function useLockScroll(active: boolean) {
  useEffect(() => {
    if (!active) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [active])
}

/** Menus open on mouse hover and close a moment after the pointer leaves; touch and keyboard use the click handlers. */
function useHoverMenu(setOpen: (id: MenuId | null) => void): Hover {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const open = useCallback(
    (id: MenuId, e: ReactPointerEvent) => {
      if (e.pointerType !== "mouse") return
      if (timer.current) clearTimeout(timer.current)
      setOpen(id)
    },
    [setOpen],
  )
  const close = useCallback(
    (e: ReactPointerEvent) => {
      if (e.pointerType !== "mouse") return
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setOpen(null), 140)
    },
    [setOpen],
  )
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  return useMemo(() => ({ open, close }), [open, close])
}

/** Escape closes everything, a press outside closes the menus, Cmd/Ctrl+K or "/" toggles the jump menu. */
function useNavShortcuts(
  navRef: RefObject<HTMLElement | null>,
  setOpen: (id: MenuId | null) => void,
  setSheet: (on: boolean) => void,
  setPalette: Dispatch<SetStateAction<boolean>>,
) {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(null)
        setSheet(false)
        return
      }
      const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']")
      // A page that uses "/" itself (Discovery focuses its prompt) marks the field with data-owns-slash and keeps the key.
      const slash = e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector("[data-owns-slash]")
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || slash) {
        e.preventDefault()
        setPalette((v) => !v)
      }
    }
    const onResize = () => window.innerWidth >= 1024 && setSheet(false)
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    window.addEventListener("resize", onResize)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("resize", onResize)
    }
  }, [navRef, setOpen, setSheet, setPalette])
}

// ── Pieces of the bar ────────────────────────────────────────────────────────

const LINK_BASE =
  "os-focus relative flex h-9 items-center rounded-md px-3 text-[13px] transition-colors hover:text-[var(--os-fg)] after:absolute after:inset-x-3 after:bottom-[-15px] after:h-[2px] after:bg-[var(--os-ac)] after:transition-transform after:duration-200"

/** The four tools, then More. The page you are on gets a green bar under its label. */
function DesktopLinks({ pathname, open, setOpen, hover }: { pathname: Pathname; open: MenuId | null; setOpen: (id: MenuId | null) => void; hover: Hover }) {
  const moreActive = MORE_LINKS.some((item) => isActive(pathname, item.href))
  return (
    <div className="hidden items-center gap-0.5 lg:flex">
      {PRIMARY_LINKS.map((item) => {
        const active = isActive(pathname, item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            data-target
            aria-current={active ? "page" : undefined}
            className={`${LINK_BASE} ${active ? "font-medium text-[var(--os-fg)] after:scale-x-100" : "text-[var(--os-mut)] after:scale-x-0"}`}
          >
            {item.label}
          </Link>
        )
      })}
      <div className="relative" onPointerEnter={(e) => hover.open("more", e)} onPointerLeave={hover.close}>
        <button
          type="button"
          aria-expanded={open === "more"}
          aria-controls="os-menu-more"
          onClick={() => setOpen(open === "more" ? null : "more")}
          className={`${LINK_BASE} gap-1.5 ${moreActive ? "font-medium after:scale-x-100" : "after:scale-x-0"} ${moreActive || open === "more" ? "text-[var(--os-fg)]" : "text-[var(--os-mut)]"}`}
        >
          More
          <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform duration-200 ${open === "more" ? "rotate-180" : ""}`} strokeWidth={1.75} />
        </button>
        {open === "more" ? (
          <div id="os-menu-more" className="absolute left-0 top-full z-10 mt-[7px] w-[340px] rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)] p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]">
            {MORE_LINKS.map((item) => (
              <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={() => setOpen(null)} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Right-hand side on desktop: a placeholder while the session loads, then the account menu or the sign-in buttons. */
function AccountArea({ me, pathname, open, setOpen, hover, onSignOut }: { me: Me | undefined; pathname: Pathname; open: MenuId | null; setOpen: (id: MenuId | null) => void; hover: Hover; onSignOut: () => void }) {
  if (me === undefined) return <span aria-hidden="true" className="os-skel hidden h-8 w-[132px] lg:block" />
  if (!me) {
    return (
      <div className="hidden items-center gap-2 lg:flex">
        <Link href="/login" className="os-btn os-btn-line os-btn-sm">
          Sign in
        </Link>
        <Link href="/signin" data-target className="os-btn os-btn-primary os-btn-sm">
          Get started
        </Link>
      </div>
    )
  }
  return (
    <div className="relative hidden lg:block" onPointerEnter={(e) => hover.open("account", e)} onPointerLeave={hover.close}>
      <button
        type="button"
        aria-expanded={open === "account"}
        aria-controls="os-menu-account"
        aria-label="Account menu"
        onClick={() => setOpen(open === "account" ? null : "account")}
        className="os-focus flex h-9 items-center gap-2 rounded-md border border-[color:var(--os-line2)] py-1 pl-1 pr-2 transition-colors hover:border-[color:var(--os-line3)] hover:bg-[var(--os-s2)]"
      >
        <Avatar me={me} />
        <ChevronDown aria-hidden="true" className={`size-3.5 text-[var(--os-mut)] transition-transform duration-200 ${open === "account" ? "rotate-180" : ""}`} strokeWidth={1.75} />
      </button>
      {open === "account" ? (
        <div id="os-menu-account" className="absolute right-0 top-full z-10 mt-[7px] w-[280px] rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)] p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]">
          <div className="px-3 pb-2 pt-2">
            <p className="truncate text-[14px] font-semibold text-[var(--os-fg)]">{me.name || "Your account"}</p>
            {me.email ? <p className="truncate text-[12.5px] text-[var(--os-mut)]">{me.email}</p> : null}
          </div>
          <div className="border-t border-[color:var(--os-line)] pt-1">
            {NAV_GROUPS[2].items.map((item) => (
              <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={() => setOpen(null)} />
            ))}
          </div>
          <div className="mt-1 border-t border-[color:var(--os-line)] pt-1">
            <button type="button" onClick={onSignOut} className="os-focus flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-[14px] font-medium text-[var(--os-body)] transition-colors hover:bg-[var(--os-s2)] hover:text-[var(--os-fg)]">
              <LogOut className="size-4 text-[var(--os-mut)]" strokeWidth={1.75} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** The phone menu: every group, the jump menu, support, and the account. */
function MobileSheet({ pathname, me, onClose, onSearch, onSignOut }: { pathname: Pathname; me: Me | undefined; onClose: () => void; onSearch: () => void; onSignOut: () => void }) {
  return (
    <div id="os-mobile-nav" className="fixed inset-x-0 bottom-0 top-16 z-[200] overflow-y-auto overscroll-contain bg-[var(--os-bg)] lg:hidden">
      <div className="mx-auto max-w-[560px] px-4 pb-10 pt-4">
        <button type="button" onClick={onSearch} className="os-btn os-btn-line w-full !justify-start !gap-3 text-[var(--os-mut)]">
          <Search aria-hidden="true" />
          Search or jump to a page
        </button>
        {NAV_GROUPS.map((group) => (
          <section key={group.short} className="border-b border-[color:var(--os-line)] py-3">
            <h2 className="os-eyebrow px-3 pb-1">{group.label}</h2>
            {group.items.map((item) => (
              <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={onClose} />
            ))}
          </section>
        ))}
        <div className="flex flex-col gap-2 py-4">
          <MenuRow item={MORE_LINKS[MORE_LINKS.length - 1]} active={isActive(pathname, "/howitworks")} onNavigate={onClose} />
          <SupportButton className="w-full !h-10" />
        </div>
        {me === undefined ? null : me ? (
          <div className="rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)] p-3">
            <div className="flex items-center gap-3">
              <Avatar me={me} size={36} />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[var(--os-fg)]">{me.name || "Your account"}</p>
                {me.email ? <p className="truncate text-[12.5px] text-[var(--os-mut)]">{me.email}</p> : null}
              </div>
            </div>
            <button type="button" onClick={onSignOut} className="os-btn os-btn-line mt-3 w-full">
              <LogOut aria-hidden="true" />
              Sign out
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Link href="/login" className="os-btn os-btn-line">
              Sign in
            </Link>
            <Link href="/signin" className="os-btn os-btn-primary">
              Get started
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}

const skipToContent = (e: ReactMouseEvent) => {
  const main = document.querySelector("main")
  if (!main) return
  e.preventDefault()
  main.setAttribute("tabindex", "-1")
  main.focus()
}

const signOut = async () => {
  const { signOut: out } = await import("next-auth/react")
  await out({ callbackUrl: "/" })
}

export default function Navbar() {
  const pathname = usePathname()
  const [open, setOpen] = useState<MenuId | null>(null)
  const [sheet, setSheet] = useState(false)
  const [palette, setPalette] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const me = useMe()
  const mod = useModKey()
  const scrolled = useScrolled()
  const hover = useHoverMenu(setOpen)

  useNavShortcuts(navRef, setOpen, setSheet, setPalette)
  useLockScroll(sheet)

  // A new page closes whatever was open. Done while rendering, so the old menu never gets painted on the new page.
  const [seenPath, setSeenPath] = useState(pathname)
  if (seenPath !== pathname) {
    setSeenPath(pathname)
    setOpen(null)
    setSheet(false)
  }

  return (
    <>
      <SiteFonts />
      <a href="#main" onClick={skipToContent} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[300] focus:rounded-md focus:bg-[var(--os-ac)] focus:px-3 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-[var(--os-ac-ink)]">
        Skip to content
      </a>
      <header
        ref={navRef}
        className={`os-sans sticky inset-x-0 top-0 z-[100] h-16 border-b transition-colors duration-300 ${
          scrolled || sheet ? "border-[color:var(--os-line2)] bg-[var(--os-bg)]/90 backdrop-blur-xl" : "border-[color:var(--os-line)] bg-[var(--os-bg)]/70 backdrop-blur-md"
        }`}
      >
        <nav aria-label="Main" className="mx-auto flex h-full w-full max-w-[1280px] items-center gap-1 px-4 sm:px-6">
          <Link href="/" aria-label="OSHunt home" className="os-focus mr-4 flex shrink-0 items-center rounded-md text-[var(--os-fg)]">
            <Image src="/logo.png" alt="OSHunt Logo" width={45} height={45} style={{ display: "block", width: "45px", height: "45px", borderRadius: "4px", objectFit: "contain", marginLeft: "-18px" }} />
            <span style={{ fontWeight: 600, fontSize: "20px", color: "var(--os-fg)", letterSpacing: "-.01em" }}><span style={{ color: "#a8ff3e" }}>OS</span>Hunt</span>
          </Link>

          <DesktopLinks pathname={pathname} open={open} setOpen={setOpen} hover={hover} />

          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setPalette(true)} aria-label="Jump to a page or search" className="os-btn os-btn-line os-btn-sm inline-flex !gap-3 !pr-2 text-[var(--os-mut)]">
              <Search aria-hidden="true" />
              <span className="font-normal">Jump to</span>
              <span className="os-kbd">{mod} K</span>
            </button>
            <SupportButton className="hidden sm:inline-flex" />
            <AccountArea me={me} pathname={pathname} open={open} setOpen={setOpen} hover={hover} onSignOut={signOut} />
            <button
              type="button"
              aria-expanded={sheet}
              aria-controls="os-mobile-nav"
              aria-label={sheet ? "Close menu" : "Open menu"}
              onClick={() => setSheet((v) => !v)}
              className="os-focus grid size-10 place-items-center rounded-md border border-[color:var(--os-line2)] text-[var(--os-fg)] transition-colors hover:bg-[var(--os-s2)] lg:hidden"
            >
              {sheet ? <X className="size-5" strokeWidth={1.75} /> : <Menu className="size-5" strokeWidth={1.75} />}
            </button>
          </div>
        </nav>
      </header>

      {sheet ? (
        <MobileSheet
          pathname={pathname}
          me={me}
          onClose={() => setSheet(false)}
          onSearch={() => {
            setSheet(false)
            setPalette(true)
          }}
          onSignOut={signOut}
        />
      ) : null}

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </>
  )
}