"use client"

/**
 * The motion kit. Small, dependency-free versions of effects from React Bits (logo loop, split text, spotlight card,
 * dot grid, scroll reveal), written for this project: transforms and opacity only, nothing runs off screen,
 * and every effect stands still when the visitor has asked for reduced motion.
 */

import Link from "next/link"
import {
  createElement,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react"

// ── Reveal ───────────────────────────────────────────────────────────────────

type RevealTag = "div" | "section" | "li" | "article" | "header" | "p" | "ul"

/**
 * Fades and lifts its children in the first time they scroll into view. Without script, and for anything already on
 * screen when the page loads, the children are simply shown, so nothing flickers and nothing is ever hidden for good.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
  as = "div",
}: {
  children: ReactNode
  delay?: number
  className?: string
  as?: RevealTag
}) {
  const ref = useRef<HTMLElement | null>(null)
  const [state, setState] = useState<"idle" | "armed" | "in">("idle")

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let io: IntersectionObserver | undefined
    // The state is set from a frame callback rather than the effect body, so React does not render twice in a row for every Reveal.
    const frame = requestAnimationFrame(() => {
      if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setState("in")
        return
      }
      const box = el.getBoundingClientRect()
      if (box.top < window.innerHeight * 0.92 && box.bottom > 0) {
        setState("in")
        return
      }
      setState("armed")
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setState("in")
            io?.disconnect()
          }
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.06 },
      )
      io.observe(el)
    })
    return () => {
      cancelAnimationFrame(frame)
      io?.disconnect()
    }
  }, [])

  const Tag = as as ElementType
  return (
    <Tag ref={ref} className={`os-reveal ${className}`.trim()} data-s={state} style={delay ? ({ transitionDelay: `${delay}ms` } as CSSProperties) : undefined}>
      {children}
    </Tag>
  )
}

// ── Spotlight ────────────────────────────────────────────────────────────────

function followPointer(e: ReactPointerEvent<HTMLElement>) {
  const el = e.currentTarget
  const box = el.getBoundingClientRect()
  el.style.setProperty("--mx", `${e.clientX - box.left}px`)
  el.style.setProperty("--my", `${e.clientY - box.top}px`)
}

/** A card whose edge-to-edge light follows the pointer. */
export function SpotCard({ children, className = "", as = "div" }: { children: ReactNode; className?: string; as?: "div" | "li" | "article" }) {
  return createElement(as, { className: `os-card os-spot ${className}`.trim(), onPointerMove: followPointer }, children)
}

/** The same card as a link. */
export function SpotLink({
  href,
  children,
  className = "",
  external = false,
  label,
}: {
  href: string
  children: ReactNode
  className?: string
  external?: boolean
  label?: string
}) {
  const cls = `os-card os-spot os-focus ${className}`.trim()
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls} onPointerMove={followPointer} aria-label={label}>
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className={cls} onPointerMove={followPointer} aria-label={label}>
      {children}
    </Link>
  )
}

// ── Split text ───────────────────────────────────────────────────────────────

/** A headline whose words rise out of a blur one after another. CSS only, so it plays before the page hydrates. */
export function SplitText({ text, className = "", delay = 0 }: { text: string; className?: string; delay?: number }) {
  const words = text.split(" ")
  return (
    <span className={className}>
      {words.map((word, i) => (
        <span key={`${word}-${i}`}>
          <span className="os-word" style={{ "--i": i, "--d": `${delay}ms` } as CSSProperties}>
            {word}
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </span>
  )
}

// ── Logo loop ────────────────────────────────────────────────────────────────

export interface LoopLogo {
  name: string
  /** SVG path data, as in components/lib/brand-logos. */
  d: string
  vb: number
  /** The logo's own colour, always shown (see brand-color.ts for the few that are lifted to stay visible). */
  color: string
  eo?: 1
}

/**
 * A row of logos that scrolls on its own and eases down to a crawl when the cursor comes near it, then eases back up
 * when it leaves. Speed is in pixels per second; `slow` is the share of it kept near the cursor. Touch has no cursor,
 * so on a phone it just keeps moving.
 */
export function LogoLoop({
  logos,
  speed = 70,
  slow = 0.1,
  direction = 1,
  gap = 44,
  label,
}: {
  logos: LoopLogo[]
  speed?: number
  slow?: number
  direction?: 1 | -1
  gap?: number
  label: string
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const seqRef = useRef<HTMLUListElement>(null)
  const [copies, setCopies] = useState(2)

  useEffect(() => {
    const root = rootRef.current
    const track = trackRef.current
    const seq = seqRef.current
    if (!root || !track || !seq) return

    let seqWidth = 0
    const measure = () => {
      seqWidth = seq.getBoundingClientRect().width
      setCopies(Math.max(2, Math.ceil(root.clientWidth / Math.max(seqWidth, 1)) + 1))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    ro.observe(seq)

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    let pointer: { x: number; y: number } | null = null
    const onMove = (e: PointerEvent) => {
      pointer = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY }
    }
    const onLeave = () => {
      pointer = null
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave)

    let onScreen = true
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
    })
    io.observe(root)

    let offset = 0
    let velocity = speed * direction
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!onScreen || reduce.matches || !seqWidth) return

      let near = false
      if (pointer) {
        const box = root.getBoundingClientRect()
        near =
          pointer.x >= box.left - 24 && pointer.x <= box.right + 24 && pointer.y >= box.top - 56 && pointer.y <= box.bottom + 56
      }
      const target = speed * direction * (near ? slow : 1)
      velocity += (target - velocity) * (1 - Math.exp(-dt * 5))
      offset = (((offset + velocity * dt) % seqWidth) + seqWidth) % seqWidth
      track.style.transform = `translate3d(${-offset}px,0,0)`
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener("pointermove", onMove)
      document.documentElement.removeEventListener("pointerleave", onLeave)
    }
  }, [speed, slow, direction])

  return (
    <div ref={rootRef} className="os-loop py-3" role="group" aria-label={label}>
      <div ref={trackRef} className="os-loop-track">
        {Array.from({ length: copies }, (_, copy) => (
          <ul
            key={copy}
            ref={copy === 0 ? seqRef : undefined}
            className="os-loop-seq"
            aria-hidden={copy > 0 ? true : undefined}
          >
            {logos.map((logo) => (
              <li key={logo.name} className="os-logo" style={{ "--c": logo.color, paddingRight: gap } as CSSProperties} title={logo.name}>
                <svg viewBox={`0 0 ${logo.vb} ${logo.vb}`} role="img" aria-label={logo.name}>
                  <path d={logo.d} fillRule={logo.eo ? "evenodd" : "nonzero"} />
                </svg>
                <span>{logo.name}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  )
}

// ── Dot field ────────────────────────────────────────────────────────────────

/**
 * A grid of faint dots behind a hero. Dots near the pointer swell and take the accent colour. Static when nothing is
 * happening: it only draws frames while the glow is moving, and not at all for reduced motion.
 */
export function DotField({ gap = 28, className = "" }: { gap?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const host = canvas?.parentElement
    const ctx = canvas?.getContext("2d")
    if (!canvas || !host || !ctx) return

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let width = 0
    let height = 0
    let accent = "#a8ff3e"
    let mx = -9999
    let my = -9999
    let glow = 0
    let goal = 0
    let raf = 0

    const paint = () => {
      ctx.clearRect(0, 0, width, height)
      const reach = 170
      for (let y = gap / 2; y < height; y += gap) {
        for (let x = gap / 2; x < width; x += gap) {
          const d = Math.hypot(x - mx, y - my)
          const k = d < reach ? (1 - d / reach) ** 2 * glow : 0
          ctx.globalAlpha = 0.16 + k * 0.8
          ctx.fillStyle = k > 0.03 ? accent : "#8d8d8d"
          ctx.beginPath()
          ctx.arc(x, y, 1.05 + k * 1.7, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    const frame = () => {
      glow += (goal - glow) * 0.12
      paint()
      raf = Math.abs(goal - glow) > 0.01 ? requestAnimationFrame(frame) : 0
    }
    const wake = () => {
      if (!raf && !reduce) raf = requestAnimationFrame(frame)
    }

    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const box = host.getBoundingClientRect()
      width = box.width
      height = box.height
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      accent = getComputedStyle(canvas).getPropertyValue("--os-ac").trim() || accent
      paint()
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(host)

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const box = host.getBoundingClientRect()
      mx = e.clientX - box.left
      my = e.clientY - box.top
      goal = 1
      wake()
    }
    const onLeave = () => {
      goal = 0
      wake()
    }
    host.addEventListener("pointermove", onMove, { passive: true })
    host.addEventListener("pointerleave", onLeave)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      host.removeEventListener("pointermove", onMove)
      host.removeEventListener("pointerleave", onLeave)
    }
  }, [gap])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 size-full ${className}`}
      style={{
        WebkitMaskImage: "radial-gradient(ellipse 80% 70% at 50% 30%, #000 25%, transparent 78%)",
        maskImage: "radial-gradient(ellipse 80% 70% at 50% 30%, #000 25%, transparent 78%)",
      }}
    />
  )
}

// ── Decrypt ──────────────────────────────────────────────────────────────────

const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789<>/_-+=*#";

/**
 * Letters shuffle and then settle into the real text, left to right. Plays once the page is ready and again when the
 * pointer touches it. The real text stays in the layout and for screen readers; the shuffle is drawn over it.
 */
export function Decrypt({ text, className = "", delay = 0 }: { text: string; className?: string; delay?: number }) {
  const [shown, setShown] = useState<string | null>(null)
  const raf = useRef(0)

  const play = (wait = 0) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    cancelAnimationFrame(raf.current)
    const total = 700
    let start = 0
    const frame = (now: number) => {
      if (!start) start = now + wait
      const t = Math.max(0, now - start) / total
      if (t >= 1) {
        setShown(null)
        return
      }
      const settled = Math.floor(t * text.length)
      setShown(
        text
          .split("")
          .map((ch, i) => (ch === " " || i < settled ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(""),
      )
      raf.current = requestAnimationFrame(frame)
    }
    raf.current = requestAnimationFrame(frame)
  }

  useEffect(() => {
    play(delay)
    return () => cancelAnimationFrame(raf.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delay])

  return (
    <span className={`relative inline-block whitespace-nowrap ${className}`} onPointerEnter={() => play()}>
      <span className={shown === null ? "" : "invisible"}>{text}</span>
      {shown !== null ? (
        <span aria-hidden="true" className="absolute inset-0">
          {shown}
        </span>
      ) : null}
    </span>
  )
}

// ── Target cursor ────────────────────────────────────────────────────────────

/**
 * Four viewfinder corners that snap around whatever carries `data-target` while the pointer is over it. The normal
 * cursor stays; this is only a frame. Mouse and pen only, and not at all for reduced motion.
 */
export function TargetCursor() {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let current: Element | null = null
    const show = (target: Element) => {
      const r = target.getBoundingClientRect()
      const pad = 5
      el.style.width = `${r.width + pad * 2}px`
      el.style.height = `${r.height + pad * 2}px`
      el.style.transform = `translate3d(${r.left - pad}px, ${r.top - pad}px, 0)`
      el.style.opacity = "1"
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const target = (e.target as Element | null)?.closest?.("[data-target]") ?? null
      if (target === current) return
      current = target
      if (target) show(target)
      else el.style.opacity = "0"
    }
    const refresh = () => current && show(current)
    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("scroll", refresh, { passive: true })
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("scroll", refresh)
    }
  }, [])

  return (
    <div ref={box} aria-hidden="true" className="os-target">
      <i />
      <i />
      <i />
      <i />
    </div>
  )
}
