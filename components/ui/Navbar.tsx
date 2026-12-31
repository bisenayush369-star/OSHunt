"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject, type SetStateAction } from "react"
import { ChevronDown, Coffee, LogOut, Menu, Search, X } from "lucide-react"
import "@/components/site/site.css"
import "@/components/site/nav.css"
import { BMC_URL, MORE_LINKS, NAV_GROUPS, PRIMARY_LINKS, isActive, type NavItem } from "@/components/site/config"
import { NAV_ICONS } from "@/components/site/icons"
import { SiteFonts } from "@/components/site/fonts"
import { BrandLockup } from "@/components/site/mark"
import { CommandPalette } from "@/components/site/palette"
import { loadMe, type Me } from "@/components/site/session"

/**
 * The navbar of the app pages. The four tools are on the bar itself; everything else is under More and in the jump menu
 * (Cmd+K), where each entry says in one line when to use it.
 *
 * Sticky at the top and 56px tall (--os-nav). Its sizes are the ones the landing page's bar (HomeNav) uses: both take them
 * from components/site/nav.css, so the two cannot drift apart.
 */

function initials(me: NonNullable<Me>) {
  const source = (me.name || me.email || "?").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase()
}

function Avatar({ me, size = 24 }: { me: NonNullable<Me>; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (me.image && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={me.image} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="os-nav-av" style={{ width: size, height: size }} />
    )
  }
  return (
    <span aria-hidden="true" className="os-nav-av-i" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials(me)}
    </span>
  )
}

function MenuRow({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = NAV_ICONS[item.icon]
  return (
    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined} className="os-nav-row">
      <Icon className="os-nav-ico" strokeWidth={1.75} aria-hidden={true} />
      <span className="os-nav-txt">
        <span className="os-nav-label">{item.label}</span>
        <span className="os-nav-desc">{item.desc}</span>
      </span>
    </Link>
  )
}

function SupportButton({ className = "" }: { className?: string }) {
  return (
    <a href={BMC_URL} target="_blank" rel="noopener noreferrer" data-target className={`os-nav-btn os-nav-btn--line ${className}`}>
      <Coffee aria-hidden="true" />
      <span className="os-nav-long">Buy me a coffee</span>
      <span className="os-nav-short">Support</span>
    </a>
  )
}

type MenuId = "more" | "account"
type Hover = { open: (id: MenuId, e: ReactPointerEvent) => void; close: (e: ReactPointerEvent) => void }
type Pathname = ReturnType<typeof usePathname>

// ── Small hooks, so the component below reads as layout ──────────────────────

// undefined while the session loads, null for a visitor who is signed out.
function useMe() {
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    loadMe().then((value) => live && setMe(value ?? null))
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

/**
 * A mouse that reached a menu button has already opened the menu by hovering, so its click must not close it again.
 * Touch and keyboard have no hover, so for them the click toggles.
 */
function usePress() {
  const pointer = useRef("")
  return useMemo(
    () => ({
      down: (e: ReactPointerEvent) => {
        pointer.current = e.pointerType
      },
      byMouse: () => {
        const mouse = pointer.current === "mouse"
        pointer.current = ""
        return mouse
      },
    }),
    [],
  )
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

/** The four tools, then More. The page you are on gets a green bar under its label. */
function DesktopLinks({ pathname, open, setOpen, hover }: { pathname: Pathname; open: MenuId | null; setOpen: (id: MenuId | null) => void; hover: Hover }) {
  const moreActive = MORE_LINKS.some((item) => isActive(pathname, item.href))
  const press = usePress()
  return (
    <div className="os-nav-links">
      {PRIMARY_LINKS.map((item) => (
        <Link key={item.href} href={item.href} data-target aria-current={isActive(pathname, item.href) ? "page" : undefined} className="os-nav-link">
          {item.label}
        </Link>
      ))}
      <div className="os-nav-more" onPointerEnter={(e) => hover.open("more", e)} onPointerLeave={hover.close}>
        <button type="button" aria-expanded={open === "more"} aria-controls="os-menu-more" onPointerDown={press.down} onClick={() => setOpen(press.byMouse() || open !== "more" ? "more" : null)} data-active={moreActive} className="os-nav-link">
          More
          <ChevronDown aria-hidden="true" className="os-nav-chev" strokeWidth={1.75} />
        </button>
        {open === "more" ? (
          <div id="os-menu-more" className="os-nav-menu os-nav-menu--more">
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
function AccountArea({ me, pathname, open, setOpen, hover, onSignOut }: { me: Me | null | undefined; pathname: Pathname; open: MenuId | null; setOpen: (id: MenuId | null) => void; hover: Hover; onSignOut: () => void }) {
  const press = usePress()
  if (me === undefined) return <span aria-hidden="true" className="os-nav-skel os-nav-lg" />
  if (!me) {
    return (
      <div className="os-nav-auth os-nav-lg">
        <Link href="/login" className="os-nav-btn os-nav-btn--line">
          Sign in
        </Link>
        <Link href="/signin" data-target className="os-nav-btn os-nav-btn--primary">
          Get started
        </Link>
      </div>
    )
  }
  return (
    <div className="os-nav-acct" onPointerEnter={(e) => hover.open("account", e)} onPointerLeave={hover.close}>
      <button
        type="button"
        aria-expanded={open === "account"}
        aria-controls="os-menu-account"
        aria-label="Account menu"
        onPointerDown={press.down}
        onClick={() => setOpen(press.byMouse() || open !== "account" ? "account" : null)}
        className="os-nav-acct-btn"
      >
        <Avatar me={me} />
        <ChevronDown aria-hidden="true" className="os-nav-chev" strokeWidth={1.75} />
      </button>
      {open === "account" ? (
        <div id="os-menu-account" className="os-nav-menu">
          <div className="os-nav-who">
            <p className="os-nav-name">{me.name || "Your account"}</p>
            {me.email ? <p className="os-nav-mail">{me.email}</p> : null}
          </div>
          <div className="os-nav-sec">
            {NAV_GROUPS[2].items.map((item) => (
              <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={() => setOpen(null)} />
            ))}
          </div>
          <div className="os-nav-sec">
            <button type="button" onClick={onSignOut} className="os-nav-out">
              <LogOut strokeWidth={1.75} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** The phone menu: every group, the jump menu, support, and the account. */
function MobileSheet({ pathname, me, onClose, onSearch, onSignOut }: { pathname: Pathname; me: Me | null | undefined; onClose: () => void; onSearch: () => void; onSignOut: () => void }) {
  return (
    <div id="os-mobile-nav" className="os-nav-sheet">
      <div className="os-nav-sheet-in">
        <button type="button" onClick={onSearch} className="os-nav-btn os-nav-btn--line os-nav-btn--md os-nav-find">
          <Search aria-hidden="true" />
          Search or jump to a page
        </button>
        {NAV_GROUPS.map((group) => (
          <section key={group.short} className="os-nav-group">
            <h2 className="os-eyebrow">{group.label}</h2>
            {group.items.map((item) => (
              <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={onClose} />
            ))}
          </section>
        ))}
        <div className="os-nav-extra">
          <MenuRow item={MORE_LINKS[MORE_LINKS.length - 1]} active={isActive(pathname, "/howitworks")} onNavigate={onClose} />
          <SupportButton className="os-nav-btn--md os-nav-btn--wide" />
        </div>
        {me === undefined ? null : me ? (
          <div className="os-nav-card">
            <div className="os-nav-card-who">
              <Avatar me={me} size={36} />
              <div className="os-nav-txt">
                <p className="os-nav-name">{me.name || "Your account"}</p>
                {me.email ? <p className="os-nav-mail">{me.email}</p> : null}
              </div>
            </div>
            <button type="button" onClick={onSignOut} className="os-nav-btn os-nav-btn--line os-nav-btn--md">
              <LogOut aria-hidden="true" />
              Sign out
            </button>
          </div>
        ) : (
          <div className="os-nav-pair">
            <Link href="/login" className="os-nav-btn os-nav-btn--line os-nav-btn--md">
              Sign in
            </Link>
            <Link href="/signin" className="os-nav-btn os-nav-btn--primary os-nav-btn--md">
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
      <a href="#main" onClick={skipToContent} className="os-nav-skip">
        Skip to content
      </a>
      <header ref={navRef} data-solid={scrolled || sheet} className="os-nav os-nav--flow">
        <nav aria-label="Main" className="os-nav-in">
          <Link href="/" aria-label="OSHunt home" className="os-nav-logo">
            <BrandLockup />
          </Link>

          <DesktopLinks pathname={pathname} open={open} setOpen={setOpen} hover={hover} />

          <div className="os-nav-end">
            <button type="button" onClick={() => setPalette(true)} aria-label="Jump to a page or search" className="os-nav-btn os-nav-btn--line os-nav-jump">
              <Search aria-hidden="true" />
              <span>Jump to</span>
              <kbd className="os-nav-kbd">{mod} K</kbd>
            </button>
            <SupportButton className="os-nav-hide-sm" />
            <AccountArea me={me} pathname={pathname} open={open} setOpen={setOpen} hover={hover} onSignOut={signOut} />
            <button
              type="button"
              aria-expanded={sheet}
              aria-controls="os-mobile-nav"
              aria-label={sheet ? "Close menu" : "Open menu"}
              onClick={() => setSheet((v) => !v)}
              className="os-nav-burger"
            >
              {sheet ? <X strokeWidth={1.75} /> : <Menu strokeWidth={1.75} />}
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