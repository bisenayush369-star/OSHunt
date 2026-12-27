import type { CSSProperties } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { ACCOUNT_LINKS, NAV_LINKS } from "@/components/site/config"

export const metadata: Metadata = {
  title: "How it works | OSHunt",
  description: "From a search to a merged change: which OSHunt tool to open at each step, and what each one does.",
}

/** When to reach for each tool. The names and links come from NAV_LINKS, so they match the navbar. */
const WHEN: Record<string, string> = {
  "/discovery": "You want a project to work on but are not sure where to look.",
  "/trending": "You want to see the most starred repos, or the best new ones.",
  "/hunt": "You know your stack and want an open issue you can fix.",
  "/gitlense": "You found a repo or an issue and want to understand it before you start.",
}

interface Step {
  title: string
  text: string
  links?: { href: string; label: string }[]
}

/** The path from nothing to a pull request. Each line describes what the tool does today. */
const STEPS: Step[] = [
  {
    title: "Create a free account",
    text: "All four tools need one. Sign in with GitHub, Google or an email address. OSHunt asks GitHub for your basic profile and email only. It does not ask for your private repositories.",
    links: [
      { href: "/signin", label: "Create an account" },
      { href: "/login", label: "Log in" },
    ],
  },
  {
    title: "Find a project",
    text: "Describe what you want to build or learn in plain words and Discovery returns matching repos. Trending ranks repos by stars: the most starred overall, or the best new ones from the last 7, 30 or 90 days.",
    links: [
      { href: "/discovery", label: "Open Discovery" },
      { href: "/trending", label: "Open Trending" },
    ],
  },
  {
    title: "Pick an issue",
    text: "In Hunt, add a language or a framework and choose how hard you want it. Difficulty comes from the issue's real GitHub labels, like good first issue or advanced. A repo counts as active when a pull request was merged in the last 6 months. You can sort by merge odds, merge speed, unassigned first or biggest bounty.",
    links: [{ href: "/hunt", label: "Open Hunt" }],
  },
  {
    title: "Check before you claim",
    text: "Open an issue to see who is on it and whether someone already asked. Then use Draft proposal to get a short comment. Edit it and post it on GitHub yourself.",
  },
  {
    title: "Read the repo first",
    text: "Paste a repo or issue link into GitLense. You get an overview of the project and a roadmap from fork to merged pull request, written for your level, plus a chat that already knows the repo. In Hunt, Open in GitLense fills the link in for you.",
    links: [{ href: "/gitlense", label: "Open GitLense" }],
  },
  {
    title: "Make the change on GitHub",
    text: "OSHunt never opens an issue, comments or sends a pull request for you. Fork the repo, make the change and open the pull request on GitHub.",
  },
]

/** A short entrance for the blocks on this page. It does not run at all when the visitor asks for less motion. */
const RISE_CSS =
  "@media (prefers-reduced-motion: no-preference) { .hw-rise { animation: hw-rise 480ms var(--os-ease, ease-out) both; animation-delay: calc(var(--i, 0) * 55ms); } } @keyframes hw-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }"

const rise = (i: number) => ({ "--i": i }) as CSSProperties

export default function HowItWorksPage() {
  return (
    <>
      <Navbar />
      <style>{RISE_CSS}</style>
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] pt-16 text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[760px] pb-24 pt-12 sm:pt-16">
          <header className="hw-rise" style={rise(0)}>
            <h1 className="os-display text-balance text-[28px] leading-[1.15] sm:text-[34px]">How it works</h1>
            <p className="mt-4 max-w-[58ch] text-pretty text-[15px] leading-[1.7] text-[var(--os-mut)]">
              OSHunt has four tools. Each one works on its own, and together they follow the path of a contribution: find a project, pick an issue, read up on it, then make the change on GitHub.
            </p>
          </header>

          <section id="choose" aria-labelledby="choose-title" className="hw-rise mt-14 scroll-mt-24" style={rise(1)}>
            <h2 id="choose-title" className="text-[17px] font-semibold text-[var(--os-fg)]">
              Which tool do you need?
            </h2>
            <ul className="mt-4 divide-y divide-[color:var(--os-line)] border-y border-[color:var(--os-line)]">
              {NAV_LINKS.map((tool) => (
                <li key={tool.href}>
                  <Link
                    href={tool.href}
                    className="os-focus group flex touch-manipulation items-center gap-4 px-3 py-3.5 transition-colors duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-[var(--os-s1)] active:bg-[var(--os-s2)]"
                  >
                    <span className="min-w-0 flex-1 text-[13px] leading-[1.6] text-[var(--os-body)]">{WHEN[tool.href] ?? tool.desc}</span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-[var(--os-fg)]">
                      {tool.label}
                      <ArrowRight aria-hidden="true" className="h-4 w-4 text-[var(--os-mut)] transition-transform duration-150 group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section id="path" aria-labelledby="path-title" className="mt-14 scroll-mt-24">
            <h2 id="path-title" className="hw-rise text-[17px] font-semibold text-[var(--os-fg)]" style={rise(2)}>
              The path, step by step
            </h2>
            <ol className="mt-5">
              {STEPS.map((step, i) => {
                const last = i === STEPS.length - 1
                return (
                  <li key={step.title} className="hw-rise grid grid-cols-[28px_minmax(0,1fr)] gap-x-4" style={rise(i + 3)}>
                    <div className="flex flex-col items-center">
                      <span
                        aria-hidden="true"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-[6px] border border-[color:var(--os-line3)] bg-[var(--os-s1)] font-mono text-[12px] font-semibold tabular-nums text-[var(--os-ac)]"
                      >
                        {i + 1}
                      </span>
                      {!last && <span aria-hidden="true" className="mt-1.5 w-px flex-1 bg-[var(--os-line2)]" />}
                    </div>
                    <div className={last ? "min-w-0" : step.links ? "min-w-0 pb-6" : "min-w-0 pb-9"}>
                      <h3 className="text-[15px] font-semibold leading-7 text-[var(--os-fg)]">
                        <span className="sr-only">{`Step ${i + 1}: `}</span>
                        {step.title}
                      </h3>
                      <p className="mt-1 max-w-[62ch] text-pretty text-[13px] leading-[1.7] text-[var(--os-mut)]">{step.text}</p>
                      {step.links && (
                        <p className="mt-1 flex flex-wrap gap-x-5 text-[13px]">
                          {step.links.map((link) => (
                            <Link key={link.href} href={link.href} className="os-link os-focus inline-flex min-h-11 touch-manipulation items-center gap-1 rounded-sm [-webkit-tap-highlight-color:transparent]">
                              {link.label}
                              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                            </Link>
                          ))}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>

          <section id="along" aria-labelledby="along-title" className="hw-rise mt-14 scroll-mt-24" style={rise(9)}>
            <h2 id="along-title" className="text-[17px] font-semibold text-[var(--os-fg)]">
              Along the way
            </h2>
            <ul className="mt-4 divide-y divide-[color:var(--os-line)] border-y border-[color:var(--os-line)]">
              {ACCOUNT_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="os-focus group flex touch-manipulation items-center gap-4 px-3 py-3.5 transition-colors duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-[var(--os-s1)] active:bg-[var(--os-s2)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-[var(--os-fg)]">{item.label}</span>
                      <span className="mt-0.5 block text-[13px] leading-[1.6] text-[var(--os-mut)]">{item.desc}</span>
                    </span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--os-mut)] transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section id="limits" aria-labelledby="limits-title" className="hw-rise mt-14 scroll-mt-24" style={rise(10)}>
            <h2 id="limits-title" className="text-[17px] font-semibold text-[var(--os-fg)]">
              Good to know
            </h2>
            <div className="mt-3 max-w-[62ch] space-y-3 text-[13px] leading-[1.7] text-[var(--os-mut)]">
              <p>Free accounts get a daily allowance of GitHub reads and AI answers. It resets 24 hours after your first use, and the dashboard shows what is left.</p>
              <p>
                Bounty amounts, merge odds and AI answers each have limits worth knowing. They are listed under{" "}
                <Link href="/about#limits" className="os-link os-focus rounded-sm">
                  what OSHunt will not do
                </Link>
                .
              </p>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}