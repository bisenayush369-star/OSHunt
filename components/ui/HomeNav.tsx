"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject, type SetStateAction } from "react"
import { ChevronDown, LogOut, Menu, X } from "lucide-react"
import "@/components/site/site.css"
import "@/components/site/nav.css"
import { ACCOUNT_LINKS, NAV_LINKS, SUPPORT_LINK, isActive, type NavItem } from "@/components/site/config"
import { NAV_ICONS } from "@/components/site/icons"
import { SiteFonts } from "@/components/site/fonts"
import { BrandLockup } from "@/components/site/mark"
import { CommandPalette } from "@/components/site/palette"
import type { Me } from "@/components/site/session"
import { getDisplayInitials } from "@/components/lib/profile"

/**
 * The one navbar for every page, built from the HomeNav that came with the project: the logo on the left, the links, an
 * account menu with the name and email, and a menu for phones. `@/components/ui/Navbar` re-exports this file, so app pages
 * and the marketing pages (About, Features) show the same bar and nothing has to change in them.
 *
 * The bar carries the four tools and the account, nothing else. Bookmarks, Dashboard and the coffee link sit in the account
 * menu (and in the phone menu); About, Features, FAQ and Contact are in the footer. Cmd/Ctrl+K or "/" opens a jump menu.
 * A visitor who is not signed in always sees Login in the bar, on a phone too; Get started joins it from 640px up.
 * Fixed at 64px, the height pages already leave for it.
 *
 * Styling is in components/site/nav.css, plain CSS and not Tailwind classes, so a page's own global CSS (a reset such as
 * `*{margin:0;padding:0}`) cannot change how the bar looks.
 */

function Avatar({ me, size = 28 }: { me: NonNullable<Me>; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (me.image && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={me.image} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="os-nav-av" style={{ width: size, height: size }} />
    )
  }
  return (
    <span aria-hidden="true" className="os-nav-av-i" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {getDisplayInitials(me.name, me.email)}
    </span>
  )
}

function MenuRow({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = NAV_ICONS[item.icon]
  return (
    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined} className="os-nav-row">
      <Icon className="os-nav-ico" strokeWidth={1.75} aria-hidden="true" />
      <span className="os-nav-txt">
        <span className="os-nav-label">{item.label}</span>
        <span className="os-nav-desc">{item.desc}</span>
      </span>
    </Link>
  )
}

type Hover = { open: (e: ReactPointerEvent) => void; close: (e: ReactPointerEvent) => void }
type Pathname = ReturnType<typeof usePathname>

// ── Small hooks, so the component below reads as layout ──────────────────────

function useMe(): Me | null | undefined {
  const { data: session, status } = useSession()
  if (status === "loading") return undefined
  if (status === "unauthenticated" || !session?.user) return null

  return {
    id: (session.user as { id?: string }).id ?? "unknown",
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    image: session.user.image ?? null,
  }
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

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])"

/**
 * While the phone menu is open it covers the page, so Tab and Shift+Tab stay in the bar and the menu instead of walking
 * into the page behind it. A dialog opened on top (the jump menu) keeps its own keys.
 */
function useFocusLoop(active: boolean, header: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || (e.target as HTMLElement | null)?.closest?.("[role=dialog]")) return
      const scopes = [header.current, document.getElementById("os-mobile-nav")]
      const items = scopes.flatMap((el) => (el ? Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)) : [])).filter((el) => el.getClientRects().length > 0)
      if (items.length === 0) return
      const here = document.activeElement as HTMLElement | null
      const edge = e.shiftKey ? items[0] : items[items.length - 1]
      if (here === edge || !here || !items.includes(here)) {
        e.preventDefault()
        ;(e.shiftKey ? items[items.length - 1] : items[0]).focus()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [active, header])
}

/** The account menu opens on mouse hover and closes a moment after the pointer leaves; touch and keyboard use the click handler. */
function useHoverMenu(setOpen: (open: boolean) => void): Hover {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const open = useCallback(
    (e: ReactPointerEvent) => {
      if (e.pointerType !== "mouse") return
      if (timer.current) clearTimeout(timer.current)
      setOpen(true)
    },
    [setOpen],
  )
  const close = useCallback(
    (e: ReactPointerEvent) => {
      if (e.pointerType !== "mouse") return
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setOpen(false), 140)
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

/** Escape closes everything, a press outside closes the account menu, Cmd/Ctrl+K or "/" toggles the jump menu. */
function useNavShortcuts(
  navRef: RefObject<HTMLElement | null>,
  setAccountOpen: (open: boolean) => void,
  setSheet: (on: boolean) => void,
  setPalette: Dispatch<SetStateAction<boolean>>,
) {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setAccountOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccountOpen(false)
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
  }, [navRef, setAccountOpen, setSheet, setPalette])
}

// ── Pieces of the bar ────────────────────────────────────────────────────────

/** The four tools. The page you are on gets a green bar under its label. */
function DesktopLinks({ pathname }: { pathname: Pathname }) {
  return (
    <div className="os-nav-links">
      {NAV_LINKS.map((item) => (
        <Link key={item.href} href={item.href} data-target aria-current={isActive(pathname, item.href) ? "page" : undefined} className="os-nav-link">
          {item.label}
        </Link>
      ))}
    </div>
  )
}

/** Right-hand side: a placeholder while the session loads, then the account menu (desktop) or the Login and Get started buttons (every width). */
function AccountArea({ me, pathname, open, setOpen, hover, onSignOut }: { me: Me | null | undefined; pathname: Pathname; open: boolean; setOpen: (open: boolean) => void; hover: Hover; onSignOut: () => void }) {
  // A mouse that reached the button has already opened the menu by hovering, so its click must not close it again.
  // Touch and keyboard have no hover, so for them the click toggles.
  const pointer = useRef("")
  if (me === undefined) return <span aria-hidden="true" className="os-nav-skel" />
  if (!me) {
    return (
      <div className="os-nav-auth">
        <Link href="/login" aria-current={pathname === "/login" ? "page" : undefined} className="os-nav-btn os-nav-btn--line">
          Login
        </Link>
        <Link href="/signin" data-target className="os-nav-btn os-nav-btn--primary os-nav-hide-sm">
          Get started
        </Link>
      </div>
    )
  }
  return (
    <div className="os-nav-acct" onPointerEnter={hover.open} onPointerLeave={hover.close}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="os-menu-account"
        aria-label="Account menu"
        onPointerDown={(e) => {
          pointer.current = e.pointerType
        }}
        onClick={() => {
          setOpen(pointer.current === "mouse" ? true : !open)
          pointer.current = ""
        }}
        className="os-nav-acct-btn"
      >
        <Avatar me={me} />
        <ChevronDown aria-hidden="true" className="os-nav-chev" strokeWidth={1.75} />
      </button>
      {open ? (
        <div id="os-menu-account" className="os-nav-menu">
          <div className="os-nav-who">
            <p className="os-nav-name">{me.name || "Your account"}</p>
            {me.email ? <p className="os-nav-mail">{me.email}</p> : null}
          </div>
          <div className="os-nav-sec">
            {[...ACCOUNT_LINKS, SUPPORT_LINK].map((item) => (
              <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={() => setOpen(false)} />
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

/** The phone menu: the four tools, the coffee link, and the account. */
function MobileSheet({ pathname, me, onClose, onSignOut }: { pathname: Pathname; me: Me | null | undefined; onClose: () => void; onSignOut: () => void }) {
  return (
    <div id="os-mobile-nav" className="os-nav-sheet">
      <div className="os-nav-sheet-in">
        <div className="os-nav-sheet-a">
          {NAV_LINKS.map((item) => (
            <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={onClose} />
          ))}
        </div>
        <div className="os-nav-sheet-b">
          {me ? ACCOUNT_LINKS.map((item) => <MenuRow key={item.href} item={item} active={isActive(pathname, item.href)} onNavigate={onClose} />) : null}
          <MenuRow item={SUPPORT_LINK} active={isActive(pathname, SUPPORT_LINK.href)} onNavigate={onClose} />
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
              Login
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

export default function HomeNav() {
  const pathname = usePathname()
  const [accountOpen, setAccountOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [palette, setPalette] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const me = useMe()
  const scrolled = useScrolled()
  const hover = useHoverMenu(setAccountOpen)

  useNavShortcuts(navRef, setAccountOpen, setSheet, setPalette)
  useLockScroll(sheet)
  useFocusLoop(sheet, navRef)

  // A new page closes whatever was open. Done while rendering, so the old menu never gets painted on the new page.
  const [seenPath, setSeenPath] = useState(pathname)
  if (seenPath !== pathname) {
    setSeenPath(pathname)
    setAccountOpen(false)
    setSheet(false)
  }

  return (
    <>
      <SiteFonts />
      <a href="#main" onClick={skipToContent} className="os-nav-skip">
        Skip to content
      </a>
      <header ref={navRef} data-solid={scrolled || sheet} className="os-nav">
        <nav aria-label="Main" className="os-nav-in">
          <Link href="/" aria-label="OSHunt home" className="os-nav-logo">
            <BrandLockup />
          </Link>

          <DesktopLinks pathname={pathname} />

          <div className="os-nav-end">
            <AccountArea me={me} pathname={pathname} open={accountOpen} setOpen={setAccountOpen} hover={hover} onSignOut={signOut} />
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

      {sheet ? <MobileSheet pathname={pathname} me={me} onClose={() => setSheet(false)} onSignOut={signOut} /> : null}

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </>
  )
}