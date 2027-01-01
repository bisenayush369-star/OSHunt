"use client"

import Link from "next/link"
import { useCallback, useEffect, useState, type CSSProperties } from "react"
import { Coffee, Lock, RefreshCw } from "lucide-react"
import "@/components/site/site.css"
import Navbar from "@/components/ui/Navbar"
import { loadMe, type Me } from "@/components/site/session"

/**
 * Usage and limits. Every number here comes from /api/usage, which reads the same counters the server enforces,
 * so what this page shows is what will happen: the day's allowance, when it resets, and the per-minute pace.
 */

type Usage = {
  tier: "free" | "pro"
  resetsAt: string
  usage: { github: { used: number; limit: number }; ai: { used: number; limit: number } }
  burst?: { ai?: number; github?: number }
  features: Array<{ key: string; locked: boolean; cost?: { github?: number; ai?: number } }>
}

const FEATURE_LABELS: Record<string, { label: string; text: string }> = {
  git_analyzer: { label: "GitLense briefing", text: "Reads a repo or an issue and writes the briefing." },
  agent_chat: { label: "GitLense chat", text: "One answer to one question." },
}

function resetText(iso: string, now: number): string {
  if (!iso) return "The allowance starts at your first use and resets 24 hours later."
  const ms = new Date(iso).getTime() - now
  if (!Number.isFinite(ms)) return "The allowance resets 24 hours after your first use."
  if (ms <= 0) return "Resetting now."
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return `Resets in ${h}h ${m}m`
}

/** One tick per unit while the limit is small (15 reads is 15 ticks), and 40 ticks standing for the whole limit when it is large. */
const MAX_TICKS = 40

function Meter({ title, text, used, limit, pace, one, many }: { title: string; text: string; used: number; limit: number; pace: string; one: string; many: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    const t = requestAnimationFrame(() => setArmed(true))
    return () => cancelAnimationFrame(t)
  }, [])
  const ticks = Math.max(1, Math.min(limit, MAX_TICKS))
  const share = limit > 0 ? Math.min(1, used / limit) : 0
  const filled = used <= 0 ? 0 : Math.max(1, Math.round(share * ticks))
  const left = Math.max(0, limit - used)
  const tone = share >= 1 ? "var(--os-danger)" : share >= 0.8 ? "var(--os-warn)" : "var(--os-ac)"
  return (
    <section className="os-card p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[15px] font-medium text-[var(--os-fg)]">{title}</h2>
        <p className="os-mono text-[13px] tabular-nums text-[var(--os-mut)]">
          <span className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--os-fg)]">{used}</span> / {limit}
        </p>
      </div>
      <p className="mt-1 text-[13.5px] text-[var(--os-mut)]">{text}</p>
      <div
        role="progressbar"
        aria-label={`${title} used`}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        aria-valuetext={`${Math.min(used, limit)} of ${limit} used`}
        className="os-ticks mt-5"
        style={{ "--tone": tone } as CSSProperties}
      >
        {Array.from({ length: ticks }, (_, i) => (
          <i key={i} data-on={armed && i < filled ? "" : undefined} style={{ transitionDelay: `${i * 16}ms` }} />
        ))}
      </div>
      <p className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13.5px]">
        <span className={left === 0 ? "font-medium text-[var(--os-danger)]" : "text-[var(--os-body)]"}>
          {left === 0 ? `No ${many} left. They wait for the reset.` : `${left} ${left === 1 ? one : many} left`}
        </span>
        <span className="os-mono text-[12px] text-[var(--os-mut)]">{pace}</span>
      </p>
    </section>
  )
}

/** Session, usage numbers and a clock for the reset text. Polls slowly, and again on focus or when another feature reports a use. */
function useUsage() {
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/usage", { cache: "no-store", credentials: "same-origin" })
      if (res.status === 401) {
        setMe(null)
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      setUsage((await res.json()) as Usage)
      setState("ready")
    } catch {
      setState((s) => (s === "ready" ? s : "error"))
    }
  }, [])

  useEffect(() => {
    let live = true
    loadMe().then((value) => {
      if (!live) return
      setMe(value ?? null)
      if (value) void refresh()
    })
    return () => {
      live = false
    }
  }, [refresh])

  useEffect(() => {
    if (!me) return
    const again = () => document.visibilityState === "visible" && void refresh()
    window.addEventListener("usage:updated", again)
    window.addEventListener("focus", again)
    document.addEventListener("visibilitychange", again)
    const poll = window.setInterval(again, 15_000)
    const clock = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => {
      window.removeEventListener("usage:updated", again)
      window.removeEventListener("focus", again)
      document.removeEventListener("visibilitychange", again)
      window.clearInterval(poll)
      window.clearInterval(clock)
    }
  }, [me, refresh])

  return { me, usage, state, now, refresh }
}

function SignedOutCard() {
  return (
    <div className="os-card mt-8 p-6 sm:p-8">
      <h2 className="text-[16px] font-bold text-[var(--os-fg)]">Sign in to see your usage</h2>
      <p className="mt-2 max-w-[52ch] text-[14px] leading-[1.65] text-[var(--os-mut)]">Limits belong to your account, so there is nothing to show until you are signed in.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/login?callbackUrl=%2Fdashboard" className="os-btn os-btn-primary">
          Sign in
        </Link>
        <Link href="/signin" className="os-btn os-btn-line">
          Create an account
        </Link>
      </div>
    </div>
  )
}

function AccountBar({ me, plan }: { me: Me | null | undefined; plan: string }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-y border-[color:var(--os-line)] py-3.5">
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold text-[var(--os-fg)]">{me === undefined ? "Loading account" : me?.name || me?.email || "Your account"}</p>
        {me?.email && me?.name ? <p className="truncate text-[12.5px] text-[var(--os-mut)]">{me.email}</p> : null}
      </div>
      <p className="os-eyebrow gap-2">
        plan
        <span className="os-tag text-[var(--os-fg)]">{plan}</span>
      </p>
    </div>
  )
}

function UsageBody({ usage }: { usage: Usage }) {
  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Meter
          title="GitHub reads"
          text="Repo and issue lookups made for you."
          used={usage.usage.github.used}
          limit={usage.usage.github.limit}
          pace={usage.burst?.github ? `${usage.burst.github} per minute at most` : "Daily allowance pace"}
          one="read"
          many="reads"
        />
        <Meter
          title="AI answers"
          text="Briefings, chat answers and drafts."
          used={usage.usage.ai.used}
          limit={usage.usage.ai.limit}
          pace={usage.burst?.ai ? `${usage.burst.ai} per minute at most` : "Daily allowance pace"}
          one="answer"
          many="answers"
        />
      </div>

      <h2 className="os-eyebrow mt-12">What uses the allowance</h2>
      <ul className="mt-3 divide-y divide-[color:var(--os-line)] border-y border-[color:var(--os-line)]">
        {usage.features.map((feature) => {
          const info = FEATURE_LABELS[feature.key] ?? { label: feature.key.replace(/_/g, " "), text: "" }
          const cost = [feature.cost?.github ? `${feature.cost.github} GitHub` : "", feature.cost?.ai ? `${feature.cost.ai} AI` : ""].filter(Boolean).join(" + ")
          return (
            <li key={feature.key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3.5">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[var(--os-fg)]">{info.label}</p>
                {info.text ? <p className="text-[13.5px] text-[var(--os-mut)]">{info.text}</p> : null}
              </div>
              {feature.locked ? (
                <p className="flex items-center gap-1.5 text-[13px] text-[var(--os-mut)]">
                  <Lock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Supporters only
                </p>
              ) : (
                <p className="os-mono text-[12px] text-[var(--os-body)]">
                  {cost || "Free"}
                  {feature.cost ? " per use" : ""}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function SupportRow() {
  return (
    <div className="mt-12 flex flex-col gap-4 border-t border-[color:var(--os-line)] pt-8 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-[58ch]">
        <h2 className="text-[15px] font-bold text-[var(--os-fg)]">OSHunt is free. The AI calls are not.</h2>
        <p className="mt-1.5 text-[14px] leading-[1.65] text-[var(--os-mut)]">The daily limits keep the bill fair for everyone. If OSHunt helps you, a coffee pays for the servers and the models.</p>
      </div>
      <Link href="/coffee" className="os-btn os-btn-primary shrink-0">
        <Coffee aria-hidden="true" />
        Buy me a coffee
      </Link>
    </div>
  )
}

export default function DashboardPage() {
  const { me, usage, state, now, refresh } = useUsage()
  const signedOut = me === null
  const plan = usage ? (usage.tier === "pro" ? "Supporter" : "Free") : "…"

  return (
    <>
      <Navbar />
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[960px] pb-24 pt-10 sm:pt-14">
          <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div>
              <h1 className="os-display text-[28px] leading-[1.15] sm:text-[34px]">Your limits</h1>
              <p className="mt-3 max-w-[60ch] text-[14.5px] leading-[1.65] text-[var(--os-mut)]">
                Two daily allowances and one pace limit. When an allowance runs out, the features that use it wait for the reset. Nothing here is charged.
              </p>
            </div>
            {usage ? <p className="os-mono text-[12px] text-[var(--os-mut)]">{resetText(usage.resetsAt, now)}</p> : null}
          </header>

          {signedOut ? (
            <SignedOutCard />
          ) : (
            <>
              <AccountBar me={me} plan={plan} />
              {state === "error" ? (
                <div className="os-card mt-6 flex flex-wrap items-center justify-between gap-3 p-5">
                  <p className="text-[13px] text-[var(--os-body)]">Your usage could not be loaded. Nothing has been used up by this.</p>
                  <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={() => void refresh()}>
                    <RefreshCw aria-hidden="true" />
                    Try again
                  </button>
                </div>
              ) : null}
              {usage ? (
                <UsageBody usage={usage} />
              ) : state === "loading" && me ? (
                <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
                  {[0, 1].map((i) => (
                    <div key={i} className="os-skel h-[158px]" />
                  ))}
                </div>
              ) : null}
              <SupportRow />
            </>
          )}
        </div>
      </main>
    </>
  )
}