import type { CSSProperties, ReactNode } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Compass, Target, Telescope, TrendingUp, type LucideIcon } from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { NAV_LINKS } from "@/components/site/config"
import { BOOKMARK_LIMITS } from "@/components/lib/bookmarks/config"

export const metadata: Metadata = {
  title: "Features | OSHunt",
  description: "What Discovery, Trending, Hunt and GitLense show you, how each one works, and what to know before you rely on it.",
}

interface Row {
  term: string
  text: ReactNode
}

interface Tool {
  id: string
  href: string
  icon: LucideIcon
  summary: string
  rows: Row[]
  note: string
}

/**
 * What each tool does today. Every line here describes something the page really offers: the names, filters and sorts are
 * the ones on the tool's own screen. The tool names and links come from NAV_LINKS, so they match the navbar.
 */
const TOOLS: Tool[] = [
  {
    id: "discovery",
    href: "/discovery",
    icon: Compass,
    summary: "Describe the project you want in a sentence and find it on GitHub.",
    rows: [
      { term: "Your sentence", text: "Read with plain rules, not AI. What it understood shows as chips, and you can remove any of them." },
      { term: "Quick topics", text: "AI & ML, DevOps, CLI Tools, Beginner Friendly, Hidden Gems and more, for when you do not know what to type." },
      { term: "Filters", text: "Language, license, owner, stars, forks, last updated, created, archived, and templates only." },
      { term: "Sort", text: "Best match, most stars, most forks, recently updated or most reliable." },
      { term: "Reliability", text: "A short checklist worked out from public data. The panel lists every check, so you can see why a repo scored as it did." },
      { term: "Repo panel", text: "Overview, Start, Stack and Activity. The Start steps come from the files in the repo's root, and README sections show the heading they came from." },
    ],
    note: "No AI. Stars, forks and dates are GitHub's.",
  },
  {
    id: "trending",
    href: "/trending",
    icon: TrendingUp,
    summary: "Ranked GitHub repositories, with search, filters and a panel for each repo.",
    rows: [
      { term: "Popular", text: "The most starred repos of all time." },
      { term: "New", text: "Repos created in the last 7, 30 or 90 days, ranked by stars. A minimum star count keeps empty repos out." },
      { term: "Search", text: "Look up any repo on GitHub from the search box." },
      { term: "Filters", text: "Language, minimum stars from 1k to 50k, last updated, and hide archived." },
      { term: "Sort", text: "Stars, growth (stars gained per day since the repo was created), forks, open issues, last updated, age or name." },
      { term: "Repo panel", text: "Stars over time, commits and releases, languages and tools, community, and the commands to run it." },
    ],
    note: "No AI. Stars, forks and dates are GitHub's. Growth and activity are worked out from them, and each one says how.",
  },
  {
    id: "hunt",
    href: "/hunt",
    icon: Target,
    summary: "Open issues for your stack, sorted by your chances.",
    rows: [
      { term: "Your stack", text: "Pick up to six languages, frameworks or tools. A language finds repos written in it, and a framework or tool finds issues that mention it." },
      { term: "Difficulty", text: "Easy, Medium, Hard or Extreme, matched to the labels maintainers use, such as good first issue, intermediate or advanced." },
      { term: "Switches", text: "Paid bounties shows only issues with a bounty. Active repos only hides repos with no pull request merged in the last 6 months." },
      { term: "Sort", text: "Newest, recently active, least or most commented, most reactions, unassigned first, best merge odds, fastest merge or biggest bounty. Combine up to four." },
      { term: "Claim check", text: "Open an issue to see who is assigned, who has already asked to take it, and whether a pull request is linked." },
      { term: "Next steps", text: "Draft proposal writes a short comment you can edit and post yourself. Open in GitLense carries the issue over for a briefing." },
    ],
    note: "Difficulty follows the labels maintainers set, and projects use them differently. Merge odds are a guide, and bounties are read from the issue text.",
  },
  {
    id: "gitlense",
    href: "/gitlense",
    icon: Telescope,
    summary: "Paste a link and get a briefing before you start.",
    rows: [
      { term: "Any link", text: "A GitHub repo, issue or pull request." },
      { term: "Real files", text: "It reads the file tree, manifests, docs and the files most worth opening, not only the README." },
      { term: "Your level", text: "Explorer explains every term. Architect shows how the repo is wired. Veteran skips the tour and points out trade-offs and risks." },
      { term: "Roadmap", text: "Step by step from fork to merged pull request, with the commands and files." },
      { term: "File explanations", text: "Open a file to see what it does, its main parts, how to change it and what to watch out for." },
      { term: "Chat", text: "A chat that already knows the repo. One question gets one complete answer." },
    ],
    note: "Public repositories only. Every file path is checked against the repo's file tree. It uses AI, so check what it says against the code.",
  },
]

const label = (href: string) => NAV_LINKS.find((tool) => tool.href === href)?.label ?? href

const EVERYWHERE: Row[] = [
  {
    term: "Bookmarks",
    text: (
      <>
        Save a repo from Discovery or Trending, or an issue from Hunt. A bookmark keeps the details as you saved them, up to {BOOKMARK_LIMITS.maxItemsPerUser} in all.{" "}
        <Link href="/bookmarks" className="os-link os-focus rounded-sm">
          Open bookmarks
        </Link>
      </>
    ),
  },
  {
    term: "Dashboard",
    text: (
      <>
        Your daily allowance of GitHub reads and AI answers, what is left, when it resets and the per-minute pace.{" "}
        <Link href="/dashboard" className="os-link os-focus rounded-sm">
          Open the dashboard
        </Link>
      </>
    ),
  },
  { term: "Sign in", text: "Email, Google or GitHub. GitHub gives OSHunt your basic profile and email only." },
  {
    term: "Cost",
    text: (
      <>
        Free, with no paid plans. If it saved you time, you can{" "}
        <Link href="/coffee" className="os-link os-focus rounded-sm">
          buy me a coffee
        </Link>
        .
      </>
    ),
  },
]

const JUMP = [...TOOLS.map((tool) => ({ id: tool.id, text: label(tool.href) })), { id: "everywhere", text: "Across the tools" }]

/** A short entrance for the header. It does not run at all when the visitor asks for less motion. */
const RISE_CSS =
  "@media (prefers-reduced-motion: no-preference) { .ft-rise { animation: ft-rise 480ms var(--os-ease, ease-out) both; animation-delay: calc(var(--i, 0) * 55ms); } } @keyframes ft-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }"

const rise = (i: number) => ({ "--i": i }) as CSSProperties

function FeatureList({ rows }: { rows: Row[] }) {
  return (
    <dl className="mt-4 divide-y divide-[color:var(--os-line)] border-y border-[color:var(--os-line)]">
      {rows.map((row) => (
        <div key={row.term} className="grid gap-1 py-3.5 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-6">
          <dt className="text-[13.5px] font-semibold text-[var(--os-fg)]">{row.term}</dt>
          <dd className="text-[14px] leading-[1.65] text-[var(--os-mut)]">{row.text}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function FeaturesPage() {
  return (
    <>
      <Navbar />
      <style>{RISE_CSS}</style>
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[760px] pb-24 pt-10 sm:pt-14">
          <header className="ft-rise" style={rise(0)}>
            <h1 className="os-display text-balance text-[28px] leading-[1.15] sm:text-[34px]">Features</h1>
            <p className="mt-4 max-w-[58ch] text-pretty text-[15px] leading-[1.7] text-[var(--os-mut)]">
              What each OSHunt tool shows you, how it works, and what to know before you rely on it.
            </p>
          </header>

          <nav aria-label="On this page" className="ft-rise mt-6" style={rise(1)}>
            <ul className="flex flex-wrap gap-2">
              {JUMP.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="os-focus inline-flex min-h-10 touch-manipulation items-center rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)] px-3 text-[13px] text-[var(--os-body)] transition-colors duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-[var(--os-s2)] active:bg-[var(--os-s2)]"
                  >
                    {item.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {TOOLS.map((tool) => {
            const Icon = tool.icon
            const name = label(tool.href)
            return (
              <section key={tool.id} id={tool.id} aria-labelledby={`${tool.id}-title`} className="mt-14 scroll-mt-24">
                <div className="flex items-start gap-3">
                  <Icon aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--os-mut)]" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <h2 id={`${tool.id}-title`} className="text-[17px] font-semibold text-[var(--os-fg)]">
                      {name}
                    </h2>
                    <p className="mt-1 text-[14px] leading-[1.65] text-[var(--os-mut)]">{tool.summary}</p>
                  </div>
                </div>
                <FeatureList rows={tool.rows} />
                <p className="mt-3 max-w-[62ch] text-[14px] leading-[1.65] text-[var(--os-mut)]">
                  <span className="font-semibold text-[var(--os-fg)]">Good to know. </span>
                  {tool.note}
                </p>
                <Link
                  href={tool.href}
                  className="os-link os-focus mt-1 inline-flex min-h-11 touch-manipulation items-center gap-1 rounded-sm text-[13px] [-webkit-tap-highlight-color:transparent]"
                >
                  Open {name}
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </section>
            )
          })}

          <section id="everywhere" aria-labelledby="everywhere-title" className="mt-14 scroll-mt-24">
            <h2 id="everywhere-title" className="text-[17px] font-semibold text-[var(--os-fg)]">
              Across the tools
            </h2>
            <FeatureList rows={EVERYWHERE} />
            <p className="mt-4 max-w-[62ch] text-[14px] leading-[1.65] text-[var(--os-mut)]">
              What OSHunt will not do is on the{" "}
              <Link href="/about#ab-never" className="os-link os-focus rounded-sm">
                About page
              </Link>
              , and the{" "}
              <Link href="/faq" className="os-link os-focus rounded-sm">
                FAQ
              </Link>{" "}
              answers the common questions.
            </p>
          </section>
        </div>
      </main>
    </>
  )
}