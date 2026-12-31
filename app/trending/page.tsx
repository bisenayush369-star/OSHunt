"use client"

/**
 * Trending: ranked GitHub repositories with live search, filters, charts and a details panel.
 *
 * Lists come from /api/trending (the search box uses the same route in search mode) and a repository's details from
 * /api/trending/repo. Nothing on this page is invented and nothing on it uses AI. Stars, forks, issues and dates are
 * GitHub's. Every other figure (growth, activity, language share) is worked out from those and says how, where it is
 * shown. The README sections in the details panel are text read out of the README, with the heading they came from.
 *
 * The look is the OSHunt design system (neutral-black surfaces, JetBrains Mono, 6px corners) with amber as this
 * area's accent (see DESIGN.md). Colour is carried by data: language and tool logos, and four tones that always mean the same thing.
 */

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject } from "react"
import useSWR from "swr"
import {
  Archive,
  ArrowDown,
  ArrowDownAZ,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock3,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  GitFork,
  GitPullRequest,
  LayoutGrid,
  MessageSquare,
  Minus,
  PanelRight,
  RefreshCw,
  RotateCcw,
  Rows3,
  Scale,
  Search,
  SlidersHorizontal,
  Star,
  Telescope,
  TrendingUp,
  TriangleAlert,
  X,
} from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { RequireAuth } from "@/components/auth/RequireAuth"
import { useBookmarks } from "@/components/hooks/useBookmarks"
import { TtlCache } from "@/components/lib/discovery/cache"
import type { RepoWithBlurb } from "@/components/lib/repo-types"
import { brandLogo } from "@/components/lib/brand-logos"
import { visibleColor } from "@/components/site/brand-color"
import type { ReadmeInsight } from "@/components/lib/readme-insight"
import type { GithubRepo } from "@/components/lib/github"

// ─── Types ──────────────────────────────────────────────────────────────────
type Mode = "popularity" | "recent"
type WindowKey = "7" | "30" | "90"
type StarFloor = "" | "1000" | "5000" | "10000" | "50000"
type PushedKey = "" | "7" | "30" | "90"
type SortKey = "stars" | "pace" | "forks" | "issues" | "pushed" | "created" | "name"
type Dir = "asc" | "desc"
type View = "board" | "cards"
type Tone = "amber" | "sky" | "ok" | "rose"

// Everything the page remembers in its address bar. Only values that differ from the defaults are written.
interface Params {
  mode: Mode
  windowKey: WindowKey
  language: string
  stars: StarFloor
  pushed: PushedKey
  hideArchived: boolean
  sort: SortKey
  dir: Dir
  view: View
  q: string
  repo: string
}

type ListFilters = Pick<Params, "mode" | "windowKey" | "language" | "stars" | "pushed" | "hideArchived">

// One repository with everything the board and the cards need already worked out, so they never repeat the maths.
interface Row {
  key: string
  repo: GithubRepo
  fullName: string
  owner: string
  name: string
  avatar: string
  description: string
  language: string | null
  topics: string[]
  stars: number
  forks: number
  issues: number
  ageDays: number | null
  // Average stars per day since the repository was created. A lifetime average, not a recent rate.
  pace: number | null
  createdAt: string | null
  pushedAt: string | null
  archived: boolean
  license: string | null
  url: string
}

interface FeedPage {
  repos: GithubRepo[]
  query: string
}

interface InsightIssue {
  number: number
  title: string
  url: string
  labels: { name: string; color: string }[]
  comments: number
  createdAt: string
  updatedAt: string
  author: string
}

// What /api/trending/repo answers (part=core).
interface Insight {
  repo: {
    fullName: string
    description: string | null
    homepage: string | null
    license: string | null
    defaultBranch: string
    createdAt: string
    pushedAt: string
    stars: number
    forks: number
    watchers: number
    openIssues: number
    archived: boolean
    isFork: boolean
    topics: string[]
    language: string | null
    sizeKb: number
    hasDiscussions: boolean
    owner: { login: string; avatarUrl: string; type: string }
  }
  languages: { name: string; bytes: number }[]
  readme: ReadmeInsight | null
  issues: { recent: InsightIssue[]; goodFirst: InsightIssue[] }
  contributors: { login: string; avatarUrl: string; contributions: number }[]
  release: { tag: string; name: string; publishedAt: string; url: string; prerelease: boolean } | null
  partial: string[]
}

interface StarPoint {
  t: number
  n: number
}
// What /api/trending/repo answers (part=history).
interface History {
  starHistory: { points: StarPoint[]; exact: boolean; limited: boolean; measuredTo: number } | null
  commitActivity: { pending: boolean; weeks: { t: number; total: number }[] } | null
  partial: string[]
}

interface Release {
  tag: string
  name: string
  publishedAt: string
  url: string
  prerelease: boolean
}
interface StackItem {
  name: string
  kind: string
  from: string
}
// What /api/trending/repo answers (part=extra): the parts of the details that need a handful of extra GitHub calls.
interface Extra {
  community: { health: number; files: { readme: boolean; license: boolean; codeOfConduct: boolean; contributing: boolean; issueTemplate: boolean; pullRequestTemplate: boolean } } | null
  releases: Release[]
  commits: { sha: string; message: string; author: string; login: string; avatarUrl: string; date: string; url: string }[]
  pulls: { open: number | null; closed: { sample: number; merged: number; medianDays: number | null } | null }
  issueFlow: { sample: number; medianDays: number | null } | null
  contributorsCount: number | null
  stack: { items: StackItem[]; manifests: string[]; workflows: number }
  partial: string[]
}

// ─── Constants ──────────────────────────────────────────────────────────────
// Mirrors `PAGE_SIZE` in /api/trending: a page shorter than this is the last one.
const PAGE_SIZE = 12
// GitHub search only serves the first 1,000 results.
const MAX_PAGE = Math.floor(1000 / PAGE_SIZE)
const SEARCH_INPUT_ID = "trending-search-input"
const DAY_MS = 86_400_000
const WEEK_MS = 7 * DAY_MS

const MODES: ReadonlyArray<{ value: Mode; label: string; hint: string; icon: typeof Star }> = [
  { value: "popularity", label: "Popular", hint: "Most starred of all time", icon: Star },
  { value: "recent", label: "New", hint: "Created recently, by stars", icon: Clock3 },
]

// Mirrors NEW_WINDOWS in /api/trending. `minStars` keeps each window from filling up with empty repositories.
const WINDOWS: ReadonlyArray<{ value: WindowKey; label: string; short: string; days: number; minStars: number }> = [
  { value: "7", label: "7 days", short: "7d", days: 7, minStars: 10 },
  { value: "30", label: "30 days", short: "30d", days: 30, minStars: 30 },
  { value: "90", label: "90 days", short: "90d", days: 90, minStars: 100 },
]

const STAR_FLOORS: ReadonlyArray<{ value: StarFloor; label: string; text: string }> = [
  { value: "", label: "Auto", text: "Default stars" },
  { value: "1000", label: "1k", text: "At least 1k stars" },
  { value: "5000", label: "5k", text: "At least 5k stars" },
  { value: "10000", label: "10k", text: "At least 10k stars" },
  { value: "50000", label: "50k", text: "At least 50k stars" },
]

const PUSHED: ReadonlyArray<{ value: PushedKey; label: string; text: string }> = [
  { value: "", label: "Any time", text: "Any time" },
  { value: "7", label: "7 days", text: "Updated in 7 days" },
  { value: "30", label: "30 days", text: "Updated in 30 days" },
  { value: "90", label: "90 days", text: "Updated in 90 days" },
]

// GitHub's language names, most used first. The route accepts any GitHub language; these are the ones with a logo.
const LANGUAGES = [
  "TypeScript", "JavaScript", "Python", "Go", "Rust", "Java", "C++", "C#", "C", "PHP", "Ruby", "Swift",
  "Kotlin", "Dart", "Shell", "Lua", "Zig", "Scala", "Elixir", "Haskell", "Vue", "Svelte", "Jupyter Notebook", "Julia",
  "HTML", "CSS", "Dockerfile", "Objective-C", "PowerShell", "R", "Perl", "Clojure", "OCaml", "Nix", "Solidity", "Astro",
  "GDScript", "WebAssembly", "Nim", "Crystal", "Erlang", "Fortran", "Elm", "F#", "MDX", "Vim Script", "HCL", "CMake",
  "CoffeeScript", "D", "Racket", "Gleam",
] as const
// The same character set the route accepts, so a typed language can never carry a search qualifier.
const LANGUAGE_PATTERN = /^[A-Za-z0-9#+.\- ]{1,30}$/

const SORTS: ReadonlyArray<{ value: SortKey; label: string; hint: string; icon: typeof Star; column: string }> = [
  { value: "stars", label: "Stars", hint: "Total stars on GitHub", icon: Star, column: "Stars" },
  { value: "pace", label: "Growth", hint: "Stars gained per day since it was created", icon: TrendingUp, column: "Per day" },
  { value: "forks", label: "Forks", hint: "Copies other people made", icon: GitFork, column: "Forks" },
  { value: "issues", label: "Open issues", hint: "Open issues and pull requests", icon: CircleDot, column: "Issues" },
  { value: "pushed", label: "Last updated", hint: "Most recent push", icon: Clock3, column: "Updated" },
  { value: "created", label: "Created", hint: "Day the repository was created", icon: CalendarDays, column: "Age" },
  { value: "name", label: "Name", hint: "Alphabetical, owner first", icon: ArrowDownAZ, column: "Repository" },
]
const defaultDir = (sort: SortKey): Dir => (sort === "name" ? "asc" : "desc")

const DEFAULT_PARAMS: Params = {
  mode: "popularity",
  windowKey: "30",
  language: "",
  stars: "",
  pushed: "",
  hideArchived: false,
  sort: "stars",
  dir: "desc",
  view: "board",
  q: "",
  repo: "",
}

const DEFAULT_FILTERS: ListFilters = { mode: DEFAULT_PARAMS.mode, windowKey: DEFAULT_PARAMS.windowKey, language: "", stars: "", pushed: "", hideArchived: false }

// Fallback colours for a language that has no logo. Languages with a logo use the logo's own colour.
const FALLBACK_COLORS: Record<string, string> = { Makefile: "#8fa0c6", Assembly: "#b88a3c", Mojo: "#ff4c1f", Batchfile: "#9fb0d6", TeX: "#7f9bc4", Roff: "#7aa3b8" }
// GitHub reports no language for a repository with no code in it (a list, a book, notes, data). It is a group of its own, not a gap.
const DOCS_LANGUAGE = "Docs & data"
const langColor = (name: string | null | undefined) => (name ? visibleColor(brandLogo(name)?.color ?? FALLBACK_COLORS[name] ?? "#8d8d8d") : "#4d4d4d")

// Tones keep one meaning each on this page. Colour never carries a meaning alone: every use has a word or a number too.
const TONE_VAR: Record<Tone, string> = { amber: "var(--tr-amber)", sky: "var(--tr-sky)", ok: "var(--tr-ok)", rose: "var(--tr-rose)" }

// ─── Small helpers ──────────────────────────────────────────────────────────
const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ")
const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties
const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
const groupedNumber = new Intl.NumberFormat("en")
const compact = (n: number) => compactNumber.format(n)
const grouped = (n: number) => groupedNumber.format(Math.round(n))
const plural = (n: number, one: string, many = `${one}s`) => `${grouped(n)} ${n === 1 ? one : many}`
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

function timeAgo(iso: string | null | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : Number.NaN
  if (!Number.isFinite(t)) return "unknown"
  const minutes = Math.max(0, Math.floor((now - t) / 60_000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  return `${Math.floor(days / 365)}y ago`
}

function formatAge(days: number | null): string {
  if (days === null) return "unknown"
  if (days < 1) return "today"
  if (days < 30) return `${Math.floor(days)}d`
  if (days < 365) return `${Math.floor(days / 30)}mo`
  const years = days / 365
  return `${years < 10 ? years.toFixed(1).replace(/\.0$/, "") : Math.floor(years)}y`
}

function formatPace(pace: number | null): string {
  if (pace === null) return "n/a"
  if (pace < 10) return pace.toFixed(1)
  if (pace < 1000) return String(Math.round(pace))
  return compact(pace)
}

const formatDate = (t: number, withYear = true) =>
  new Date(t).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" })

function formatBytes(kb: number): string {
  if (kb < 1024) return `${Math.round(kb)} KB`
  if (kb < 1024 * 1024) return `${(kb / 1024).toFixed(1).replace(/\.0$/, "")} MB`
  return `${(kb / 1024 / 1024).toFixed(1)} GB`
}

// Repo activity from the last push, in the same words and tones Hunt uses for repo health.
function activityOf(pushedAt: string | null | undefined, now: number): { label: string; tone: Tone } {
  const t = pushedAt ? Date.parse(pushedAt) : Number.NaN
  if (!Number.isFinite(t)) return { label: "Unknown", tone: "amber" }
  const days = (now - t) / DAY_MS
  if (days <= 30) return { label: "Active", tone: "ok" }
  if (days <= 180) return { label: "Slowing", tone: "amber" }
  return { label: "Inactive", tone: "rose" }
}

// GitLense reads a repository, issue or pull request link from ?url=. Hunt hands issues over the same way.
const gitlenseHref = (url: string) => `/gitlense?url=${encodeURIComponent(url)}`

function toRow(repo: GithubRepo, now: number): Row {
  const raw = repo as Record<string, unknown>
  const fullName = repo.fullName || repo.full_name || ""
  const [owner = "", name = ""] = fullName.split("/")
  const created = repo.createdAt || repo.created_at || null
  const t = created ? Date.parse(created) : Number.NaN
  const ageDays = Number.isFinite(t) ? Math.max(0, (now - t) / DAY_MS) : null
  const stars = repo.stars ?? repo.stargazers_count ?? 0
  const license = raw.license && typeof raw.license === "object" ? (raw.license as Record<string, unknown>) : null
  const spdx = typeof license?.spdx_id === "string" && license.spdx_id !== "NOASSERTION" ? license.spdx_id : null
  return {
    key: String(repo.id ?? fullName),
    repo,
    fullName,
    owner,
    name,
    avatar: repo.owner?.avatar_url ?? repo.owner?.avatarUrl ?? "",
    description: (repo.description ?? "").trim(),
    language: repo.language || null,
    topics: repo.topics ?? [],
    stars,
    forks: repo.forks ?? repo.forks_count ?? 0,
    issues: repo.openIssues ?? repo.open_issues_count ?? 0,
    ageDays,
    pace: ageDays === null ? null : stars / Math.max(ageDays, 1),
    createdAt: created,
    pushedAt: repo.pushedAt || repo.pushed_at || null,
    archived: raw.archived === true,
    license: spdx ?? (typeof license?.name === "string" ? license.name : null),
    url: repo.htmlUrl || repo.html_url || `https://github.com/${fullName}`,
  }
}

const rowDomId = (key: string) => `tr-row-${key.replace(/[^a-zA-Z0-9_-]/g, "_")}`

const SORT_VALUE: Record<SortKey, (r: Row) => number | string | null> = {
  stars: r => r.stars,
  pace: r => r.pace,
  forks: r => r.forks,
  issues: r => r.issues,
  pushed: r => (r.pushedAt ? Date.parse(r.pushedAt) : null),
  created: r => (r.createdAt ? Date.parse(r.createdAt) : null),
  name: r => r.fullName.toLowerCase(),
}

// Stable. Rows with no value for the key go last in either direction; ties keep the order GitHub gave (stars).
function sortRows(rows: Row[], sort: SortKey, dir: Dir): Row[] {
  const value = SORT_VALUE[sort]
  const sign = dir === "asc" ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, v: value(row) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.index - b.index : a.v === null ? 1 : -1
      const c = typeof a.v === "string" ? a.v.localeCompare(b.v as string) : (a.v as number) - (b.v as number)
      return c !== 0 ? c * sign : a.index - b.index
    })
    .map(x => x.row)
}

// "owner/name" from a typed or pasted value. Anything GitHub would not allow is refused.
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/

// ─── Styles ─────────────────────────────────────────────────────────────────
// One easing for the whole page, the same one the rest of the site uses. Entrances run 250 to 900 ms. Nothing loops except the loading shimmer and
// spinner, and nothing animates width, height or position: bars, lines and reveals use transform and clip-path only.
// Under reduced motion every animation and transition stops, except the spinner, which turns slowly so loading stays visible.
// The class tr-root is also put on the menu and the panels, because they render in a portal outside the page.
// Colour: the same neutral blacks as every other page, with one amber accent. No green anywhere on this page.
const TR_CSS = `
html{scrollbar-color:rgba(141,141,141,.32) transparent}
/* Keep the shared footer above this page's isolated, fixed backdrop. */
.tr-root + footer{position:relative;z-index:1}
.tr-root{--tr-bg:var(--os-bg,#090909);--tr-s1:var(--os-s1,#101010);--tr-s2:var(--os-s2,#171717);--tr-s3:var(--os-s3,#202020);
  --tr-line:var(--os-line,#1d1d1d);--tr-line2:var(--os-line2,#2b2b2b);--tr-line3:var(--os-line3,#4d4d4d);--tr-edge:#6e7681;
  --tr-fg:#efefef;--tr-mut:#a1abb6;--tr-dim:#8d8d8d;--tr-ac:#e3b341;--tr-ac-ink:#1a1203;
  --tr-ac-wash:rgba(227,179,65,.09);--tr-ac-fill:rgba(227,179,65,.17);--tr-ac-line:rgba(227,179,65,.42);
  --tr-btn:#e3b341;--tr-btn-hi:#efc35a;--tr-btn-line:#e3b341;
  --tr-amber:#e3b341;--tr-sky:#79c0ff;--tr-rose:#ff7b72;--tr-lilac:#d2a8ff;--tr-ok:var(--tr-sky);--ease:cubic-bezier(.22,1,.36,1);
  --tr-rose-line:rgba(255,123,114,.3);--tr-rose-wash:rgba(255,123,114,.06);--tr-rose-fill:rgba(255,123,114,.11);--tr-wash:rgba(141,141,141,.04);--tr-body:#c6c6c6;--tr-other:#3d444d;
  font-family:var(--os-mono,"JetBrains Mono",var(--os-mono));color:var(--tr-fg);font-feature-settings:"tnum" 0}
.tr-root :where(button:not(:disabled),[role=button],[role=tab],[role=option],[role=radio],[role=switch],summary,a[href]){cursor:pointer}
.tr-root :where(.tr-num,.tr-fig){font-variant-numeric:tabular-nums}
/* Touch: no grey flash on tap, no double-tap delay, controls are not text to select, inner scrollers do not drag the page, and inputs are 16px on phones so iOS does not zoom. */
.tr-root{-webkit-tap-highlight-color:transparent}
.tr-root :where(button,[role=button],[role=tab],[role=option],[role=radio],[role=switch],summary,a[href]){touch-action:manipulation}
.tr-root :where(.tr-btn,.tr-chip-btn,.tr-seg>button,.tr-opt,.tr-toggle,.tr-pick){-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.tr-scroll,.tr-pop,.tr-sheet{overscroll-behavior:contain}
@media (pointer:coarse){.tr-root .tr-input,.tr-root textarea,.tr-root select{font-size:16px}}
.tr-mono{font-family:var(--os-mono)}
.tr-f:focus-visible,.tr-btn:focus-visible,.tr-seg>button:focus-visible,.tr-jump button:focus-visible,.tr-opt:focus-visible,.tr-link:focus-visible,.tr-pick:focus-visible,.tr-toggle:focus-visible,.tr-chip-btn:focus-visible,.tr-lead-row:focus-visible{outline:2px solid rgba(227,179,65,.9);outline-offset:2px}
.tr-scroll{scrollbar-width:thin;scrollbar-color:rgba(141,141,141,.24) transparent}
.tr-root ::selection{background:rgba(227,179,65,.3);color:#fff}
.tr-root{caret-color:var(--tr-ac);accent-color:var(--tr-ac)}
[data-slot=sheet-overlay]{background:rgba(3,5,10,.66)!important}
.tr-kicker{font:600 12.5px/1 var(--os-mono);color:var(--tr-mut)}

/* ── Background ──────────────────────────────────────────────────────────────
   A fixed backdrop behind everything: the same flat neutral black as every other page and the same dot field Hunt has, fading
   out from the top. No tinted wash, nothing else is drawn behind the content. */
.tr-bg{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:var(--tr-bg)}
.tr-bg::before{content:"";position:absolute;inset:0;background-image:radial-gradient(circle at 1px 1px,rgba(255,255,255,.1) 1px,transparent 0);background-size:24px 24px;
  -webkit-mask-image:radial-gradient(ellipse 85% 72% at 50% 0%,#000 16%,transparent 76%);mask-image:radial-gradient(ellipse 85% 72% at 50% 0%,#000 16%,transparent 76%)}
.tr-frame{position:relative}

/* ── Surfaces ─────────────────────────────────────────────────────────────── */
.tr-panel{background:var(--tr-s1);border:1px solid var(--tr-line2);border-radius:6px}
.tr-raised{background:var(--tr-s2);border:1px solid var(--tr-line2);border-radius:6px}
.tr-hair{border-color:var(--tr-line)}
.tr-title{font-size:13px;font-weight:600;color:var(--tr-fg);letter-spacing:-.005em}
.tr-label{font-size:12px;font-weight:500;color:var(--tr-dim)}
.tr-muted{color:var(--tr-mut)}.tr-dim{color:var(--tr-dim)}

/* ── Buttons, chips, controls ─────────────────────────────────────────────── */
.tr-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:36px;padding:0 12px;border-radius:6px;border:1px solid var(--tr-line2);background:var(--tr-s2);color:var(--tr-fg);
  font-size:13px;font-weight:500;line-height:1;white-space:nowrap;transition:background-color .15s var(--ease),border-color .15s var(--ease),color .15s var(--ease),transform .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.tr-btn:hover{background:var(--tr-s3);border-color:var(--tr-line3)}}
.tr-btn:active{transform:scale(.98)}
.tr-btn:disabled,.tr-btn[aria-disabled=true]{opacity:.5;cursor:not-allowed;pointer-events:none}
.tr-btn svg{width:15px;height:15px;flex:none}
@media (min-width:1280px){.tr-xl-hide{display:none!important}}
.tr-btn--primary{background:var(--tr-btn);border-color:var(--tr-btn-line);color:var(--tr-ac-ink);font-weight:600}
@media (hover:hover) and (pointer:fine){.tr-btn--primary:hover{background:var(--tr-btn-hi);border-color:var(--tr-btn-hi)}}
.tr-btn--more{height:44px;min-width:220px;padding:0 24px;font-size:14px;background:var(--tr-s2);border-color:var(--tr-line3);color:var(--tr-fg)}
@media (hover:hover) and (pointer:fine){.tr-btn--more:hover{background:var(--tr-s3);border-color:var(--tr-edge)}}
.tr-btn--ghost{background:transparent;border-color:transparent;color:var(--tr-mut)}
@media (hover:hover) and (pointer:fine){.tr-btn--ghost:hover{background:var(--tr-s2);border-color:transparent;color:var(--tr-fg)}}
.tr-btn--sm{height:30px;padding:0 10px;font-size:12.5px;border-radius:6px;gap:6px}
.tr-btn--icon{width:36px;padding:0}.tr-btn--icon.tr-btn--sm{width:30px}
.tr-btn[aria-pressed=true]{background:var(--tr-ac-wash);border-color:var(--tr-ac-line);color:var(--tr-ac)}
@media (max-width:639px){.tr-btn{height:40px}.tr-btn--sm{height:36px}.tr-btn--icon{width:40px}.tr-btn--icon.tr-btn--sm{width:36px}}

.tr-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--tr-line);background:rgba(141,141,141,.05);color:var(--tr-mut);font-size:12px;line-height:1;white-space:nowrap}
.tr-chip--tone{color:var(--c);border-color:color-mix(in oklab,var(--c) 32%,transparent);background:color-mix(in oklab,var(--c) 9%,transparent)}
.tr-chip-btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 6px 0 9px;border-radius:6px;border:1px solid var(--tr-line2);background:var(--tr-s2);color:var(--tr-fg);font-size:12.5px;white-space:nowrap;transition:border-color .15s var(--ease),background-color .15s var(--ease),transform .15s var(--ease)}
.tr-chip-btn:active{transform:scale(.97)}
@media (hover:hover) and (pointer:fine){.tr-chip-btn:hover{border-color:var(--tr-line3);background:var(--tr-s3)}}
.tr-chip-btn .x{display:grid;place-items:center;width:18px;height:18px;border-radius:5px;color:var(--tr-mut)}
@media (hover:hover) and (pointer:fine){.tr-chip-btn:hover .x{background:rgba(141,141,141,.14);color:var(--tr-fg)}}
.tr-kbd{display:none;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 5px;border-radius:5px;border:1px solid var(--tr-line2);box-shadow:0 1px 0 var(--tr-line3);background:var(--tr-s2);color:var(--tr-mut);font:500 12px/1 var(--os-mono)}
@media (min-width:640px){.tr-kbd{display:inline-flex}}

/* Segmented control, as on Hunt: a bordered track, a tinted slider that moves with transform, the chosen label in the accent. */
.tr-seg{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border-radius:6px;background:var(--tr-s1);border:1px solid var(--tr-line2)}
.tr-seg>button{position:relative;z-index:1;height:32px;padding:0 10px;border-radius:4px;font-size:12.5px;font-weight:600;color:var(--tr-dim);white-space:nowrap;transition:color .2s var(--ease),transform .15s var(--ease)}
.tr-seg>button:active{transform:scale(.97)}
.tr-seg--dense>button{padding:0 4px;font-size:12px}
@media (hover:hover) and (pointer:fine){.tr-seg>button:hover{color:var(--tr-fg)}}
.tr-seg>button[aria-checked=true],.tr-seg>button[aria-pressed=true]{color:var(--tr-ac)}
.tr-seg>button:disabled{opacity:.45;cursor:not-allowed}
.tr-seg>i{position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 8px - (var(--n,2) - 1) * 4px) / var(--n,2));border-radius:4px;background:var(--tr-ac-wash);border:1px solid var(--tr-ac-line);transform:translateX(calc(var(--i,0) * (100% + 4px)));transition:transform .3s var(--ease);pointer-events:none}
@media (max-width:639px){.tr-seg>button{height:36px}}

.tr-opt{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:8px 10px;border-radius:6px;border:1px solid var(--tr-line2);background:var(--tr-s1);text-align:left;transition:border-color .15s var(--ease),background-color .15s var(--ease),transform .15s var(--ease)}
.tr-opt:active{transform:scale(.985)}
@media (hover:hover) and (pointer:fine){.tr-opt:hover{border-color:var(--tr-line3);background:var(--tr-s2)}}
.tr-opt[aria-checked=true]{border-color:var(--tr-ac-line);background:var(--tr-ac-wash)}
.tr-opt:disabled{opacity:.45;cursor:not-allowed}
.tr-pick{display:flex;align-items:center;gap:8px;min-height:34px;padding:6px 8px;border-radius:6px;border:1px solid transparent;font-size:12px;color:var(--tr-mut);text-align:left;transition:background-color .15s var(--ease),color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.tr-pick:hover{background:var(--tr-s2);color:var(--tr-fg)}}
.tr-pick:active{background:var(--tr-s2);color:var(--tr-fg)}
.tr-pick[aria-checked=true]{background:var(--tr-ac-wash);border-color:var(--tr-ac-line);color:var(--tr-fg)}
/* The Hunt toggle: a full-width row with the label on the left and a small square check on the right. */
.tr-toggle{display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;min-height:46px;padding:10px 14px;border-radius:6px;border:1px solid var(--tr-line2);background:var(--tr-s1);color:var(--tr-mut);text-align:left;transition:border-color .2s var(--ease),background-color .2s var(--ease),color .2s var(--ease),transform .15s var(--ease)}
.tr-toggle:active{transform:scale(.985)}
@media (hover:hover) and (pointer:fine){.tr-toggle:hover{border-color:var(--tr-line3)}}
.tr-toggle[aria-checked=true]{border-color:var(--tr-ac-line);background:var(--tr-ac-wash);color:var(--tr-ac)}
.tr-toggle:disabled{opacity:.45;cursor:not-allowed}
.tr-toggle .box{display:grid;place-items:center;flex:none;width:18px;height:18px;border-radius:4px;background:var(--tr-s3);color:var(--tr-ac-ink);transition:background-color .2s var(--ease)}
.tr-toggle[aria-checked=true] .box{background:var(--tr-ac)}
.tr-toggle .box svg{width:12px;height:12px;stroke-width:3;opacity:0;transform:scale(.6);transition:transform .2s var(--ease),opacity .2s var(--ease)}
.tr-toggle[aria-checked=true] .box svg{opacity:1;transform:scale(1)}

.tr-input{width:100%;height:36px;border-radius:6px;border:1px solid var(--tr-edge);background:var(--tr-s2);color:var(--tr-fg);padding:0 10px 0 32px;font-size:13px;outline:none;transition:border-color .15s var(--ease)}
.tr-input::placeholder{color:var(--tr-dim)}
.tr-input:focus{border-color:rgba(227,179,65,.7)}

/* ── Search ───────────────────────────────────────────────────────────────── */
.tr-search{position:relative;display:flex;align-items:center;gap:12px;height:48px;padding:0 14px;border-radius:6px;background:var(--tr-s1);border:1px solid var(--tr-edge);
  transition:border-color .2s var(--ease),box-shadow .2s var(--ease)}
@media (hover:hover) and (pointer:fine){.tr-search:hover{border-color:var(--tr-dim)}}
.tr-search:focus-within{border-color:var(--tr-ac);outline:2px solid rgba(227,179,65,.9);outline-offset:2px}
.tr-search input{flex:1;min-width:0;height:100%;background:transparent;border:0;outline:none;color:var(--tr-fg);font-size:16px}
.tr-search input::placeholder{color:var(--tr-dim)}
.tr-search input::-webkit-search-cancel-button{display:none}
.tr-pop{position:absolute;z-index:40;left:0;right:0;top:calc(100% + 8px);overflow:hidden;border-radius:6px;background:var(--tr-s2);border:1px solid var(--tr-line2);box-shadow:0 28px 60px -16px rgba(0,0,0,.85);animation:tr-pop .22s var(--ease) both;transform-origin:top center}
.tr-sug{display:flex;align-items:center;gap:12px;width:100%;padding:10px 14px;text-align:left;border-top:1px solid var(--tr-line);transition:background-color .12s var(--ease)}
.tr-sug:first-child{border-top:0}
@media (hover:hover) and (pointer:fine){.tr-sug:hover{background:var(--tr-s3)}}
.tr-sug[aria-selected=true]{background:rgba(227,179,65,.1)}
.tr-sug mark{background:transparent;color:var(--tr-fg);font-weight:600}

/* ── Animation ────────────────────────────────────────────────────────────── */
@keyframes tr-rise{from{opacity:0;transform:translateY(8px)}}
@keyframes tr-fade{from{opacity:0}}
@keyframes tr-pop{from{opacity:0;transform:translateY(-4px) scale(.985)}}
@keyframes tr-wipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes tr-grow{from{transform:scaleY(0)}}
@keyframes tr-sweep{from{transform:scaleX(0)}}
@keyframes tr-mark{from{opacity:0;transform:scale(.85)}}
@keyframes tr-shimmer{to{transform:translateX(100%)}}
@keyframes tr-flash{0%{background-color:rgba(227,179,65,.16)}100%{background-color:transparent}}
@keyframes tr-spin{to{transform:rotate(360deg)}}
.tr-spin{animation:tr-spin .8s linear infinite}
.tr-rise{animation:tr-rise .35s var(--ease) calc(min(var(--i,0),12) * 30ms) backwards}
.tr-fade{animation:tr-fade .4s var(--ease) both}
.tr-wipe{animation:tr-wipe 1.1s var(--ease) .1s backwards}
.tr-grow{transform-origin:bottom;animation:tr-grow .7s var(--ease) calc(var(--i,0) * 14ms + 120ms) backwards}
.tr-bar{transform-origin:left center;transform:scaleX(var(--w,0));transition:transform .45s var(--ease);animation:tr-sweep .5s var(--ease) calc(min(var(--i,0),12) * 30ms + 120ms) backwards}
.tr-markpop{animation:tr-mark .5s var(--ease) calc(var(--i,0) * 18ms + 200ms) backwards}
.tr-skel{position:relative;overflow:hidden;background:rgba(141,141,141,.07);border-radius:6px}
.tr-skel::after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,rgba(239,239,239,.07),transparent);animation:tr-shimmer 1.4s infinite}

/* ── Board ──────────────────────────────────────────────────────────────────
   One grid, three layouts, chosen by the board's own width (not the screen's), because the filter rail takes 300px
   of a wide screen. Narrow: a stacked row. Medium (860px, the narrowest that leaves the name 200px): a table without
   issues and growth. Wide (900px): every column. */
.tr-board{container:tr-board/inline-size;display:block}
.tr-board thead,.tr-board tbody{display:block}
.tr-row{position:relative;display:grid;align-items:start;column-gap:12px;row-gap:6px;padding:14px 14px 14px 12px;border-top:1px solid var(--tr-line);
  grid-template-columns:28px minmax(0,1fr);grid-template-areas:"rank ident" ". desc" ". stars" ". meta" ". acts";transition:background-color .15s var(--ease),box-shadow .15s var(--ease),opacity .2s var(--ease)}
.tr-row:first-child{border-top-color:transparent}
.tr-row[data-hot]{background:rgba(141,141,141,.06);box-shadow:inset 0 0 0 1px var(--tr-line3)}
@media (hover:hover) and (pointer:fine){.tr-row:hover{background:rgba(141,141,141,.06)}}
.tr-row[data-flash]{animation:tr-flash 1.3s var(--ease) both}
.tr-c-rank{grid-area:rank;padding-top:3px}.tr-c-ident{grid-area:ident;min-width:0}.tr-c-desc{grid-area:desc;min-width:0}
.tr-c-stars{grid-area:stars}.tr-c-meta{grid-area:meta;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px}
.tr-c-acts{grid-area:acts;display:flex;flex-wrap:wrap;gap:6px}
.tr-c-lang,.tr-c-pace,.tr-c-forks,.tr-c-issues,.tr-c-upd{display:none}
.tr-head{display:none}
.tr-ident-desc{display:none!important}
/* No single word alone on the last line of a paragraph or a heading. */
.tr-root :is(p,li,dd){text-wrap:pretty}
.tr-root :is(h1,h2,h3){text-wrap:balance}
/* From 480px the stars sit to the right of the name; below that they get their own line so the name is not cut short. */
@container tr-board (min-width:480px){
  .tr-row{grid-template-columns:28px minmax(0,1fr) auto;grid-template-areas:"rank ident stars" ". desc desc" ". meta meta" ". acts acts"}
  .tr-c-stars{text-align:right}
}
@container tr-board (min-width:860px){
  .tr-row,.tr-head{grid-template-columns:36px minmax(0,1fr) 124px 120px 64px 92px 104px;column-gap:16px}
  .tr-row{align-items:center;grid-template-areas:"rank ident lang stars forks upd acts"}
  .tr-c-desc,.tr-c-meta{display:none}
  .tr-c-lang,.tr-c-forks,.tr-c-upd{display:block}
  .tr-c-rank{padding-top:0}.tr-c-stars{text-align:left}.tr-c-acts{justify-content:flex-end}
  .tr-head{display:grid;position:sticky;top:64px;z-index:2;padding:0 14px 0 12px;height:40px;align-items:center;background:var(--tr-s1);border-bottom:1px solid var(--tr-line);border-radius:6px 6px 0 0}
  .tr-ident-desc{display:-webkit-box!important}
  .tr-act{width:30px;padding:0;background:transparent;border-color:transparent;color:var(--tr-mut)}
  @media (hover:hover) and (pointer:fine){.tr-act:hover{background:var(--tr-s3);border-color:transparent;color:var(--tr-fg)}}
  @media (hover:hover) and (pointer:fine){.tr-act[aria-pressed=true]:hover{background:var(--tr-ac-fill);border-color:var(--tr-ac-line);color:var(--tr-ac)}}
  .tr-act-label{display:none}
}
@container tr-board (min-width:900px){
  .tr-row,.tr-head{grid-template-columns:32px minmax(0,1fr) 104px 96px 72px 52px 52px 80px 90px;column-gap:10px}
  .tr-row{grid-template-areas:"rank ident lang stars pace forks issues upd acts"}
  .tr-c-pace,.tr-c-issues{display:block}
}
.tr-head>*{grid-area:auto!important}
.tr-row,.tr-card{cursor:pointer}
.tr-row:last-child{border-radius:0 0 6px 6px}
/* While a new list loads, the old rows stay in place and dim, so the page does not jump. */
.tr-board[aria-busy=true] .tr-row,.tr-cards[aria-busy=true] .tr-card{opacity:.5}
.tr-sort{display:inline-flex;align-items:center;gap:4px;padding-block:11px;margin-block:-11px;font-size:12px;font-weight:500;color:var(--tr-dim);transition:color .15s var(--ease)}
.tr-sort[data-on]{color:var(--tr-fg)}
@media (hover:hover) and (pointer:fine){.tr-sort:hover{color:var(--tr-fg)}}
.tr-sort svg{width:12px;height:12px;opacity:0;transition:opacity .15s var(--ease)}
.tr-sort[data-on] svg{opacity:1}
@media (hover:hover) and (pointer:fine){.tr-sort:hover svg{opacity:1}}

/* ── Cards ──────────────────────────────────────────────────────────────────
   The same parts as a board row (rank, avatar and name, language, stars with its bar, growth, forks, updated),
   stacked. Hairline border, no shadow lift, no glow: only the border and the surface change on hover. */
.tr-card{position:relative;display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:6px;background:var(--tr-s1);border:1px solid var(--tr-line2);
  transition:border-color .2s var(--ease),background-color .2s var(--ease),opacity .2s var(--ease)}
.tr-card[data-hot]{border-color:var(--tr-line3);background:var(--tr-s2)}
@media (hover:hover) and (pointer:fine){.tr-card:hover{border-color:var(--tr-line3);background:var(--tr-s2)}}
.tr-card[data-flash]{animation:tr-flash 1.3s var(--ease) both}
/* The name button covers the whole card, so a click anywhere opens it. The name (for its tooltip) and the other
   actions sit above that area, and isolate stops these z-indexes painting over anything outside the card. */
.tr-card{isolation:isolate}
.tr-card-hit{cursor:pointer}
.tr-card-hit::after{content:"";position:absolute;inset:0;z-index:1;border-radius:6px}
.tr-card-hit>*,.tr-card .tr-act{position:relative;z-index:2}
.tr-clamp1{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tr-clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tr-clamp3{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tr-meter{position:relative;height:3px;border-radius:2px;background:rgba(141,141,141,.12);overflow:hidden}
.tr-meter>i{position:absolute;inset:0;border-radius:2px;background:var(--tr-ac);transform-origin:left center;transform:scaleX(var(--w,0))}
.tr-meter--lg{height:6px;border-radius:3px}.tr-meter--lg>i{border-radius:3px}

/* ── Charts ───────────────────────────────────────────────────────────────── */
.tr-chart text{font-family:inherit;font-variant-numeric:tabular-nums}
.tr-grid{stroke:rgba(141,141,141,.1);stroke-width:1;shape-rendering:crispEdges}
.tr-axis{stroke:rgba(141,141,141,.26);stroke-width:1;shape-rendering:crispEdges}
.tr-tick{fill:var(--tr-dim);font-size:11px}
.tr-tip{position:absolute;z-index:5;pointer-events:none;min-width:170px;max-width:260px;padding:10px 12px;border-radius:6px;background:var(--tr-s2);border:1px solid var(--tr-line3);box-shadow:0 20px 40px -12px rgba(0,0,0,.8);
  font-size:12px;line-height:1.4;transition:transform .14s var(--ease),opacity .14s var(--ease);will-change:transform}
.tr-tip[data-off]{opacity:0}
.tr-chart .tr-grow{transform-box:fill-box}
.tr-scrub{touch-action:pan-y;outline:none;border-radius:6px}
.tr-scrub:focus-visible{outline:2px solid rgba(227,179,65,.9);outline-offset:3px}
/* Leaders: one row per repository. The name column and the value column have fixed widths so the faint grid lines can be laid over the bars' column. */
.tr-lead{position:relative;container-type:inline-size;--lw:clamp(140px,46%,300px);--vw:76px}
.tr-lead-rows{--rh:34px}
.tr-lead-row{position:relative;display:grid;align-items:center;grid-template-columns:var(--lw) minmax(0,1fr) var(--vw);width:100%;height:var(--rh);text-align:left;border-radius:6px;transition:background-color .15s var(--ease)}
.tr-lead-row[data-on]{background:var(--tr-ac-wash)}
@media (hover:hover) and (pointer:fine){.tr-lead-row:hover{background:var(--tr-ac-wash)}}
.tr-lead-row:active{background:var(--tr-ac-wash)}
.tr-lead-grid{position:absolute;top:0;bottom:0;left:var(--lw);right:var(--vw);pointer-events:none}
.tr-lead-grid i{position:absolute;top:0;bottom:0;width:1px;background:var(--tr-line)}
.tr-lead-track{position:relative;height:100%}
.tr-lead-bar{position:absolute;left:0;right:0;top:50%;height:10px;margin-top:-5px;border-radius:3px;background:var(--tr-ac);transform-origin:left center;transform:scaleX(var(--w,0));transition:transform .45s var(--ease),filter .2s var(--ease)}
.tr-lead-row[data-on] .tr-lead-bar{filter:brightness(1.18)}
@media (hover:hover) and (pointer:fine){.tr-lead-row:hover .tr-lead-bar{filter:brightness(1.18)}}
@container (max-width:520px){
  .tr-lead-rows{--rh:58px}
  .tr-lead-row{grid-template-columns:minmax(0,1fr) auto;grid-template-rows:32px 18px;align-content:center}
  .tr-lead-row>:nth-child(1){grid-area:1/1}
  .tr-lead-row>:nth-child(2){grid-area:2/1/3/3;margin:0 10px 0 8px}
  .tr-lead-row>:nth-child(3){grid-area:1/2}
  .tr-lead-grid,.tr-lead-ticks{display:none}
}

/* ── Details panel ─────────────────────────────────────────────────────────── */
.tr-jump{position:sticky;top:0;z-index:4;display:flex;gap:2px;overflow-x:auto;padding:0 10px;background:var(--tr-bg);border-bottom:1px solid var(--tr-line);scrollbar-width:none}
.tr-jump::-webkit-scrollbar{display:none}
.tr-jump button{position:relative;flex:none;height:44px;padding:0 12px;font-size:13px;font-weight:500;color:var(--tr-mut);transition:color .15s var(--ease)}
.tr-jump button[aria-current=true]{color:var(--tr-fg)}
@media (hover:hover) and (pointer:fine){.tr-jump button:hover{color:var(--tr-fg)}}
.tr-jump button::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;background:var(--tr-ac);transform:scaleX(0);transition:transform .3s var(--ease)}
.tr-jump button[aria-current=true]::after{transform:scaleX(1)}
.tr-sec{scroll-margin-top:56px}
.tr-prose{font-size:14px;line-height:1.65;color:var(--tr-body)}
.tr-cmd{position:relative;display:block;overflow-x:auto;padding:10px 44px 10px 12px;border-radius:6px;background:var(--tr-bg);border:1px solid var(--tr-line);font:12.5px/1.6 var(--os-mono);color:var(--tr-body);white-space:pre}
.tr-link{padding-block:7px;margin-block:-7px;color:var(--tr-fg);text-decoration:underline;text-decoration-color:rgba(141,141,141,.38);text-underline-offset:3px;transition:text-decoration-color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.tr-link:hover{text-decoration-color:var(--tr-ac)}}
.tr-issue{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;padding:12px 14px;border-top:1px solid var(--tr-line);transition:background-color .15s var(--ease)}
.tr-issue:first-child{border-top:0}
@media (hover:hover) and (pointer:fine){.tr-issue:hover{background:rgba(141,141,141,.035)}}

/* ── Page title ───────────────────────────────────────────────────────────── */
.tr-root h1.tr-h1{margin:0;font-size:clamp(21px,1.6vw,24px);line-height:1.25;letter-spacing:-.02em}
.tr-root p.tr-lede{max-width:112ch;font-size:13px;line-height:1.65}

/* ── Compact desktop scale ────────────────────────────────────────────────────
   Closer to framer.com: 32px controls, 13px text, spacing utilities at 80%. Only for a mouse or trackpad at 640px and
   up, so phones and tablets keep the bigger touch targets above. To make everything bigger or smaller, edit this block. */
@media (min-width:640px) and (pointer:fine){
  .tr-root{--spacing:.2rem}
  .tr-root :is(.os-nav,.os-nav-sheet,.os-pal){--spacing:.25rem}
  .tr-btn{height:32px;font-size:12.5px;gap:6px}
  .tr-btn svg{width:14px;height:14px}
  .tr-btn--sm{height:28px;font-size:12px}
  .tr-btn--icon{width:32px}.tr-btn--icon.tr-btn--sm{width:28px}
  .tr-btn--more{height:36px;min-width:180px;font-size:13px}
  .tr-chip{height:22px;font-size:11.5px}
  .tr-chip-btn{height:26px;font-size:12px}
  .tr-seg>button{height:28px;font-size:12px}
  .tr-seg--dense>button{padding:0 2px;font-size:11.5px}
  .tr-opt{min-height:38px;padding:6px 9px}
  .tr-pick{min-height:30px;padding-block:5px}
  .tr-toggle{min-height:38px;padding:7px 12px}
  .tr-input{height:32px;font-size:12.5px}
  .tr-search{height:40px;gap:10px;padding:0 12px}
  .tr-search input{font-size:13.5px}
  .tr-row{padding-block:10px}
  .tr-head{height:34px}
  .tr-card{padding:14px;gap:10px}
  .tr-jump button{height:38px;font-size:12.5px}
  .tr-prose{font-size:13px}
  .tr-kicker{font-size:12px}
}

@media (prefers-reduced-motion:reduce){
  .tr-root *,.tr-root *::before,.tr-root *::after{animation:none!important;transition:none!important}
  .tr-skel::after{display:none}
  .tr-pop,.tr-sheet,.tr-sheet *{animation:none!important;transition:none!important}
  /* Not scoped to .tr-root: the spinner also turns inside the portal. */
  .tr-spin{animation:tr-spin 3s linear infinite!important}
}
`

// ─── Hooks ──────────────────────────────────────────────────────────────────
const subscribeToNothing = () => () => {}

// false during SSR and hydration, true afterwards. Gates anything that touches `document`.
function useHasMounted() {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false)
}

function useReducedMotion() {
  return useSyncExternalStore(
    notify => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
      mq.addEventListener("change", notify)
      return () => mq.removeEventListener("change", notify)
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  )
}

// false on the server and during hydration, then the real answer.
function useMediaQuery(query: string) {
  return useSyncExternalStore(
    notify => {
      const mq = window.matchMedia(query)
      mq.addEventListener("change", notify)
      return () => mq.removeEventListener("change", notify)
    },
    () => window.matchMedia(query).matches,
    () => false
  )
}

function useScrolledPast(threshold: number) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > threshold)
    const id = window.setTimeout(onScroll, 0)
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.clearTimeout(id)
      window.removeEventListener("scroll", onScroll)
    }
  }, [threshold])
  return past
}

// Eases from whatever is on screen to `target`, so a number that changes (more repositories loaded) glides to its
// new value instead of starting again from zero. Under reduced motion it just returns the target.
function useCountUp(target: number, durationMs = 900) {
  const reduce = useReducedMotion()
  const [value, setValue] = useState(0)
  const fromRef = useRef(0)
  useEffect(() => {
    if (reduce) return
    const from = fromRef.current
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const next = from + (target - from) * (1 - Math.pow(1 - t, 4))
      fromRef.current = next
      setValue(next)
      if (t < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [target, reduce, durationMs])
  return reduce ? target : value
}

// The element's width, kept current. The element must always be rendered, or the observer never attaches.
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(entries => setWidth(Math.round(entries[0]?.contentRect.width ?? 0)))
    observer.observe(el)
    const id = window.setTimeout(() => setWidth(Math.round(el.getBoundingClientRect().width)), 0)
    return () => {
      window.clearTimeout(id)
      observer.disconnect()
    }
  }, [])
  return [ref, width] as const
}

// Arrow-key movement inside a group of controls marked data-roving. Arrows move focus; Enter or Space chooses.
function rovingKeyDown(e: ReactKeyboardEvent<HTMLElement>) {
  const next = new Set(["ArrowDown", "ArrowRight"])
  const prev = new Set(["ArrowUp", "ArrowLeft"])
  if (!next.has(e.key) && !prev.has(e.key) && e.key !== "Home" && e.key !== "End") return
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-roving]:not(:disabled)"))
  if (items.length === 0) return
  const at = items.indexOf(document.activeElement as HTMLElement)
  let to = at
  if (e.key === "Home") to = 0
  else if (e.key === "End") to = items.length - 1
  else if (next.has(e.key)) to = (at + 1) % items.length
  else to = at <= 0 ? items.length - 1 : at - 1
  e.preventDefault()
  items[to]?.focus()
}

// ─── Address-bar state ──────────────────────────────────────────────────────
// The filters live in the URL, so a link shares exactly what you see and a reload keeps it. The URL is the single
// source of truth: reading goes through useSyncExternalStore (the server snapshot is the defaults, so hydration
// matches), writing goes through history.replaceState. Only values that differ from the defaults are written, and
// everything read back is checked against the lists above.
const URL_EVENT = "trending:url"

function subscribeUrl(notify: () => void) {
  window.addEventListener("popstate", notify)
  window.addEventListener(URL_EVENT, notify)
  return () => {
    window.removeEventListener("popstate", notify)
    window.removeEventListener(URL_EVENT, notify)
  }
}
const readSearch = () => window.location.search
const readSearchOnServer = () => ""

function parseParams(search: string): Params {
  const p = new URLSearchParams(search)
  const mode: Mode = p.get("list") === "new" ? "recent" : "popularity"
  const sort = SORTS.find(s => s.value === p.get("sort"))?.value ?? DEFAULT_PARAMS.sort
  const dir = p.get("dir")
  const language = (p.get("lang") ?? "").trim()
  const q = (p.get("q") ?? "").trim().slice(0, 100)
  const repo = p.get("repo") ?? ""
  return {
    mode,
    // The window belongs to "New" only. For "Popular" it is always the default, so nothing invisible can count as a filter.
    windowKey: mode === "recent" ? (WINDOWS.find(w => w.value === p.get("window"))?.value ?? DEFAULT_PARAMS.windowKey) : DEFAULT_PARAMS.windowKey,
    language: LANGUAGE_PATTERN.test(language) ? language : "",
    stars: STAR_FLOORS.find(s => s.value !== "" && s.value === p.get("stars"))?.value ?? "",
    pushed: PUSHED.find(s => s.value !== "" && s.value === p.get("pushed"))?.value ?? "",
    hideArchived: p.get("archived") === "hide",
    sort,
    dir: dir === "asc" || dir === "desc" ? dir : defaultDir(sort),
    view: p.get("view") === "cards" ? "cards" : "board",
    q: q.length >= 2 ? q : "",
    repo: REPO_PATTERN.test(repo) ? repo : "",
  }
}

function buildSearch(p: Params): string {
  const q = new URLSearchParams()
  if (p.mode === "recent") q.set("list", "new")
  if (p.mode === "recent" && p.windowKey !== DEFAULT_PARAMS.windowKey) q.set("window", p.windowKey)
  if (p.language) q.set("lang", p.language)
  if (p.stars) q.set("stars", p.stars)
  if (p.pushed) q.set("pushed", p.pushed)
  if (p.hideArchived) q.set("archived", "hide")
  if (p.sort !== DEFAULT_PARAMS.sort) q.set("sort", p.sort)
  if (p.dir !== defaultDir(p.sort)) q.set("dir", p.dir)
  if (p.view !== DEFAULT_PARAMS.view) q.set("view", p.view)
  if (p.q) q.set("q", p.q)
  if (p.repo) q.set("repo", p.repo)
  const text = q.toString()
  return text ? `?${text}` : ""
}

function useTrendingParams() {
  const search = useSyncExternalStore(subscribeUrl, readSearch, readSearchOnServer)
  const params = useMemo(() => parseParams(search), [search])
  const update = useCallback((patch: Partial<Params>) => {
    const next = { ...parseParams(window.location.search), ...patch }
    const href = `${window.location.pathname}${buildSearch(next)}${window.location.hash}`
    window.history.replaceState(window.history.state, "", href)
    window.dispatchEvent(new Event(URL_EVENT))
  }, [])
  return [params, update] as const
}

// ─── Talking to the routes ──────────────────────────────────────────────────
// A failed request, with what the page needs to explain it: the server's readable message, its machine code
// (needs_github_connect) and, for a rate limit, how many seconds GitHub asked us to wait.
class FeedError extends Error {
  code?: string
  status?: number
  retryAfter?: number
  constructor(message: string, extra: { code?: string; status?: number; retryAfter?: number } = {}) {
    super(message)
    this.name = "FeedError"
    this.code = extra.code
    this.status = extra.status
    this.retryAfter = extra.retryAfter
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { signal })
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err
    throw new FeedError("Can't reach the server. Check your connection and try again.")
  }
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) {
    const body = (data ?? {}) as { error?: unknown; code?: unknown }
    throw new FeedError(typeof body.error === "string" && body.error ? body.error : "Something went wrong. Please try again.", {
      code: typeof body.code === "string" ? body.code : undefined,
      status: res.status,
      retryAfter: Number.parseInt(res.headers.get("retry-after") ?? "", 10) || undefined,
    })
  }
  return data as T
}

// ─── The list ───────────────────────────────────────────────────────────────
// One hook for both lists: the trending list, and the results of a committed search. Both page the same way.
const feedCache = new TtlCache<FeedPage>(5 * 60 * 1000)

function listParams(f: ListFilters, q: string, page: number) {
  const p = new URLSearchParams({ page: String(page) })
  if (q) {
    // Search looks at every public repository. Only the language filter narrows it.
    p.set("mode", "search")
    p.set("q", q)
    if (f.language) p.set("language", f.language)
    return p
  }
  p.set("mode", f.mode)
  if (f.mode === "recent") p.set("window", f.windowKey)
  if (f.language) p.set("language", f.language)
  if (f.stars) p.set("stars", f.stars)
  if (f.pushed) p.set("pushed", f.pushed)
  if (f.hideArchived) p.set("archived", "hide")
  return p
}
const listKey = (f: ListFilters, q: string, page: number) =>
  q ? `s|${q}|${f.language}|${page}` : [f.mode, f.mode === "recent" ? f.windowKey : "-", f.language, f.stars, f.pushed, f.hideArchived ? 1 : 0, page].join("|")

const NO_REPOS: GithubRepo[] = []

function useRepoList({ enabled, filters, q }: { enabled: boolean; filters: ListFilters; q: string }) {
  // `appliedQ` is the search the rows belong to. Rows of another search (or of the plain list) are never handed out,
  // so they cannot sit under a "Results for ..." heading while the new answer loads.
  const [state, setState] = useState<{ repos: GithubRepo[]; page: number; hasMore: boolean; appliedKey: string; appliedQ: string }>({ repos: [], page: 0, hasMore: true, appliedKey: "", appliedQ: "" })
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<FeedError | null>(null)
  const requestRef = useRef(0)
  const { mode, windowKey, language, stars, pushed, hideArchived } = filters

  const fetchPage = useCallback(
    async (page: number, append: boolean) => {
      // Only the newest request may touch state, so a slow answer for the previous filter can't overwrite the list.
      const requestId = ++requestRef.current
      const f: ListFilters = { mode, windowKey, language, stars, pushed, hideArchived }
      const key = listKey(f, q, page)
      const show = (data: FeedPage) =>
        setState(prev => ({
          ...prev,
          repos: append ? [...prev.repos, ...data.repos] : data.repos,
          // The page advances only once it has arrived, so retrying a failed "Load more" asks for the same page.
          page,
          hasMore: data.repos.length >= PAGE_SIZE && page < MAX_PAGE,
        }))

      const cached = feedCache.get(key)
      if (cached) {
        setError(null)
        setLoadingMore(false)
        setLoading(false)
        show(cached)
        return
      }
      if (append) setLoadingMore(true)
      else {
        setLoadingMore(false)
        setLoading(true)
      }
      setError(null)
      try {
        const data = await getJson<{ repos?: unknown; query?: unknown }>(`/api/trending?${listParams(f, q, page)}`)
        const payload: FeedPage = { repos: Array.isArray(data.repos) ? (data.repos as GithubRepo[]) : [], query: typeof data.query === "string" ? data.query : "" }
        // Cached even when a newer request has taken over: the answer is still right for its own filters and page.
        if (payload.repos.length > 0) feedCache.set(key, payload)
        if (requestId !== requestRef.current) return
        show(payload)
      } catch (err) {
        if (requestId !== requestRef.current) return
        setError(err instanceof FeedError ? err : new FeedError("Failed to load repositories."))
      } finally {
        // Only the newest request owns the spinner; an older one finishing late must not switch it off.
        const latest = requestId === requestRef.current
        setLoadingMore((on) => on && !latest)
        setLoading((on) => on && !latest)
      }
    },
    [mode, windowKey, language, stars, pushed, hideArchived, q]
  )

  // Runs when the list changes. A cached list shows straight away; a request waits a moment so quick clicks
  // through the filters send one request, not three.
  const firstKey = listKey({ mode, windowKey, language, stars, pushed, hideArchived }, q, 1)
  useEffect(() => {
    if (!enabled) return
    const id = window.setTimeout(
      () => {
        setState({ repos: [], page: 0, hasMore: true, appliedKey: firstKey, appliedQ: q })
        void fetchPage(1, false)
      },
      feedCache.has(firstKey) ? 0 : 120
    )
    return () => window.clearTimeout(id)
  }, [enabled, fetchPage, firstKey, q])

  const loadMore = useCallback(() => void fetchPage(state.page + 1, true), [fetchPage, state.page])
  const reload = useCallback(() => {
    setState({ repos: [], page: 0, hasMore: true, appliedKey: firstKey, appliedQ: q })
    void fetchPage(1, false)
  }, [fetchPage, firstKey, q])

  const sameSearch = state.appliedQ === q
  return {
    repos: sameSearch ? state.repos : NO_REPOS,
    page: sameSearch ? state.page : 0,
    hasMore: sameSearch ? state.hasMore : true,
    // Also true for the few milliseconds between a filter changing and its request starting.
    loading: loading || (enabled && state.appliedKey !== firstKey),
    loadingMore,
    error,
    loadMore,
    reload,
  }
}

// ─── Suggestions while typing ───────────────────────────────────────────────
// From two characters on, a short list of matches is fetched after a short pause. The previous matches stay on
// screen until the new ones arrive, so the list does not blink while someone types.
const suggestCache = new TtlCache<GithubRepo[]>(60 * 1000)

function useSuggestions(text: string, language: string) {
  const q = text.trim()
  const active = q.length >= 2
  const [settled, setSettled] = useState({ q: "", language: "" })

  // Keep the existing 150 ms typing pause; this effect only updates the query key and never performs I/O.
  useEffect(() => {
    const id = window.setTimeout(() => setSettled({ q, language }), 150)
    return () => window.clearTimeout(id)
  }, [q, language])

  const queryReady = settled.q === q && settled.language === language
  const cacheKey = `${settled.q.toLowerCase()}|${settled.language}`
  const params = new URLSearchParams({ mode: "search", q: settled.q, size: "6" })
  if (settled.language) params.set("language", settled.language)
  const requestKey = active && settled.q.length >= 2 ? `/api/trending?${params}` : null
  const { data, error, isLoading, mutate } = useSWR<GithubRepo[]>(
    requestKey,
    async (url: string) => {
      const cached = suggestCache.get(cacheKey)
      if (cached) return cached
      const response = await getJson<{ repos?: GithubRepo[] }>(url)
      const items = Array.isArray(response.repos) ? response.repos : []
      suggestCache.set(cacheKey, items)
      return items
    },
    {
      keepPreviousData: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    },
  )

  const retry = useCallback(() => {
    suggestCache.clear()
    void mutate()
  }, [mutate])

  return {
    active,
    items: active ? data ?? [] : [],
    loading: active && (!queryReady || isLoading),
    error: active && queryReady && error ? (error instanceof Error ? error.message : "Search failed.") : "",
    retry,
  }
}

// ─── A repository's details ─────────────────────────────────────────────────
// Three calls, so one slow GitHub answer never holds the rest back: `core` (facts, README, languages, issues),
// `history` (stars and commits over time; GitHub counts stars page by page) and `extra` (health, pull requests,
// releases, recent commits, tech stack). Each part fills its own sections as it arrives.
const insightCache = new TtlCache<Insight>(10 * 60 * 1000)
const historyCache = new TtlCache<History>(10 * 60 * 1000)
const extraCache = new TtlCache<Extra>(10 * 60 * 1000)

function useRepoPart<T extends { partial: string[] }>(cache: TtlCache<T>, part: "core" | "history" | "extra", fullName: string, enabled: boolean) {
  const [nonce, setNonce] = useState(0)
  const key = `${part}:${fullName}:${nonce}`
  const valid = enabled && REPO_PATTERN.test(fullName)
  const { data, error, isLoading } = useSWR<T>(
    valid ? key : null,
    async () => {
      const cached = nonce === 0 ? cache.get(`${part}:${fullName}`) : undefined
      if (cached) return cached
      const [owner, repo] = fullName.split("/")
      const result = await getJson<T>(`/api/trending/repo?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&part=${part}`)
      // Stats GitHub is still computing are not remembered, so "check again" really asks again.
      const pending = (result as { commitActivity?: { pending?: boolean } | null }).commitActivity?.pending === true
      if (!pending) cache.set(`${part}:${fullName}`, result)
      return result
    },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    },
  )

  const reload = useCallback(() => setNonce(n => n + 1), [])
  return {
    data: valid ? data ?? null : null,
    error: valid && error ? (error instanceof FeedError ? error : new FeedError("Failed to load this repository.")) : null,
    loading: valid && isLoading,
    reload,
  }
}

// ─── Small parts ────────────────────────────────────────────────────────────

// The language's own logo, drawn from inline paths (components/lib/brand-logos.ts). A language without a logo gets its
// first letter in a small tile. GitHub reports no language for repositories with no code in them (lists, books, notes,
// data), and those get a small document tile and the words "Docs & data", so a row never looks broken.
function LangLogo({ name, size = 16, className }: { name: string | null | undefined; size?: number; className?: string }) {
  const logo = brandLogo(name)
  if (!name) {
    return (
      <span aria-hidden="true" className={cx("grid shrink-0 place-items-center rounded-[4px] border border-[var(--tr-line2)] bg-[var(--tr-s3)] text-[var(--tr-mut)]", className)} style={{ width: size, height: size }}>
        <FileText style={{ width: size * 0.62, height: size * 0.62 }} />
      </span>
    )
  }
  if (!logo) {
    return (
      <span
        aria-hidden="true"
        className={cx("grid shrink-0 place-items-center rounded-[4px] bg-[var(--tr-s3)] font-semibold text-[var(--tr-mut)]", className)}
        style={{ width: size, height: size, fontSize: Math.max(8, size * 0.5) }}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  return (
    <svg viewBox={`0 0 ${logo.vb} ${logo.vb}`} width={size} height={size} fill={logo.color} aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      <path d={logo.d} fillRule={logo.eo ? "evenodd" : undefined} />
    </svg>
  )
}

// `eager` is for avatars in the first screenful, which should not wait for the lazy-load observer.
function Avatar({ src, name, size = 32, eager = false }: { src: string; name: string; size?: number; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  const letter = (name.replace(/[^A-Za-z0-9]/g, "")[0] ?? "?").toUpperCase()
  if (!src || failed) {
    return (
      <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-[6px] bg-[var(--tr-s3)] font-semibold text-[var(--tr-mut)]" style={{ width: size, height: size, fontSize: size * 0.42 }}>
        {letter}
      </span>
    )
  }
  // GitHub resizes avatars on request; twice the shown size keeps them sharp on dense screens.
  const sized = `${src}${src.includes("?") ? "&" : "?"}s=${size * 2}`
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={sized} alt="" width={size} height={size} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} className="shrink-0 rounded-[6px] bg-[var(--tr-s3)] object-cover" style={{ width: size, height: size }} />
  )
}

function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className={cx("tr-spin shrink-0", className)}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".22" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

function Skel({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden="true" className={cx("tr-skel", className)} style={style} />
}

// A segmented control with a sliding highlight (it moves with transform, never width). Arrow keys move focus,
// Enter or Space chooses, because every choice sends a request.
function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  className,
}: {
  value: T
  options: ReadonlyArray<{ value: T; label: ReactNode; title?: string }>
  onChange: (value: T) => void
  label: string
  disabled?: boolean
  className?: string
}) {
  const index = Math.max(0, options.findIndex(o => o.value === value))
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={rovingKeyDown} className={cx("tr-seg", className)} style={cssVars({ "--n": options.length, "--i": index })}>
      <i aria-hidden="true" />
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} data-roving="" disabled={disabled} title={o.title} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Hunt's toggle: a full-width row, the label on the left, a small square check on the right. On, the row takes the accent.
function Toggle({ checked, onChange, label, hint, icon, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint?: string; icon?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="tr-toggle tr-f">
      <span className="flex min-w-0 items-center gap-2.5">
        {icon ? <span className="shrink-0 [&>svg]:size-4">{icon}</span> : null}
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold leading-tight">{label}</span>
          {hint ? <span className="mt-0.5 block text-[12px] font-normal leading-snug text-[var(--tr-dim)]">{hint}</span> : null}
        </span>
      </span>
      <span className="box" aria-hidden="true">
        <Check />
      </span>
    </button>
  )
}

function CopyButton({ text, label = "Copy", className, size = "sm" }: { text: string; label?: string; className?: string; size?: "sm" | "md" }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => setDone(false), 1600)
    return () => window.clearTimeout(id)
  }, [done])
  return (
    <button
      type="button"
      className={cx("tr-btn tr-btn--icon", size === "sm" && "tr-btn--ghost tr-btn--sm", className)}
      aria-label={done ? "Copied" : label}
      title={done ? "Copied" : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
        } catch {
          // The browser blocked clipboard access; the text stays selectable on screen.
        }
      }}
    >
      {done ? <Check className="text-[var(--tr-ac)]" aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">
        {done ? "Copied" : ""}
      </span>
    </button>
  )
}

// ─── Figures shared by the board and the cards ──────────────────────────────
// A name is how a repository is recognised, so it wraps (two lines at most) instead of being cut down to "ow…/na…". A very long owner is
// held to under half the width so it can never push the repository name out of view. The full name stays in the title.
function RepoName({ owner, name, className }: { owner: string; name: string; className?: string }) {
  return (
    <span className={cx("tr-clamp2 min-w-0 text-[14px] leading-tight", className)} title={`${owner}/${name}`}>
      <span className="inline-block max-w-[45%] truncate align-bottom text-[var(--tr-dim)]">{owner}</span>
      <span className="text-[var(--tr-dim)]">/</span>
      <span className="font-semibold text-[var(--tr-fg)]">{name}</span>
    </span>
  )
}

function LangTag({ name }: { name: string | null }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-[12.5px] text-[var(--tr-mut)]">
      <LangLogo name={name} size={16} />
      <span className="truncate" title={name ?? DOCS_LANGUAGE}>{name ?? DOCS_LANGUAGE}</span>
    </span>
  )
}

// Stars, with a bar showing the share of the most-starred repository in view. The number is GitHub's.
function StarsFig({ stars, max, index }: { stars: number; max: number; index: number }) {
  return (
    <div className="min-w-0" title={plural(stars, "star")}>
      <div className="tr-num flex items-center gap-1.5 text-[14px] font-semibold text-[var(--tr-fg)]">
        <Star className="size-3.5 shrink-0 fill-[var(--tr-amber)] text-[var(--tr-amber)]" aria-hidden="true" />
        <span>{compact(stars)}</span>
        <span className="sr-only"> stars</span>
      </div>
      <div className="tr-meter mt-1.5" aria-hidden="true">
        <i className="tr-bar" style={cssVars({ "--w": max > 0 ? clamp(stars / max, 0.02, 1) : 0, "--i": index })} />
      </div>
    </div>
  )
}

function PaceFig({ pace }: { pace: number | null }) {
  return (
    <span className="tr-num text-[13px] text-[var(--tr-fg)]" title="Stars per day, averaged since the repository was created">
      {pace === null ? "n/a" : `+${formatPace(pace)}`}
      {pace === null ? null : <span className="text-[12px] text-[var(--tr-dim)]">/day</span>}
    </span>
  )
}

function ActivityTag({ pushedAt, now, withAge = true }: { pushedAt: string | null; now: number; withAge?: boolean }) {
  const a = activityOf(pushedAt, now)
  return (
    <span className="inline-flex min-w-0 flex-col" title={pushedAt ? `Last push ${formatDate(Date.parse(pushedAt))}` : "Last push unknown"}>
      {withAge ? <span className="tr-num text-[12.5px] text-[var(--tr-fg)]">{timeAgo(pushedAt, now)}</span> : null}
      <span className="inline-flex items-center gap-1.5 text-[12px]" style={{ color: TONE_VAR[a.tone] }}>
        <i aria-hidden="true" className="inline-block size-1.5 rounded-[2px]" style={{ background: TONE_VAR[a.tone] }} />
        {a.label}
      </span>
    </span>
  )
}

function NewTag() {
  return (
    <span className="tr-chip tr-chip--tone" style={cssVars({ "--c": "var(--tr-sky)" })}>
      New
    </span>
  )
}

// ─── Page states ────────────────────────────────────────────────────────────
interface FailureInfo {
  message: string
  code?: string
  status?: number
  retryAfter?: number
}

// Every failure says what happened in plain words. A rate limit counts down to when the button works again.
function ErrorBox({ error, onRetry, title, compactMode }: { error: FailureInfo; onRetry?: () => void; title?: string; compactMode?: boolean }) {
  const limited = error.status === 429
  const [left, setLeft] = useState(limited ? (error.retryAfter ?? 0) : 0)
  useEffect(() => {
    if (left <= 0) return
    const id = window.setTimeout(() => setLeft(seconds => seconds - 1), 1000)
    return () => window.clearTimeout(id)
  }, [left])
  const connect = error.code === "needs_github_connect"
  const heading = title ?? (connect ? "Connect GitHub to continue" : limited ? "GitHub is limiting requests" : "Couldn’t load this")
  return (
    <div role="alert" className={cx("rounded-[6px] border border-[var(--tr-rose-line)] bg-[var(--tr-rose-wash)] text-center", compactMode ? "px-5 py-8" : "px-6 py-14")}>
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <span className="grid size-10 place-items-center rounded-[6px] border border-[var(--tr-rose-line)] bg-[var(--tr-rose-fill)] text-[var(--tr-rose)]">
          <TriangleAlert className="size-4" aria-hidden="true" />
        </span>
        <h2 className="text-[15px] font-semibold text-[var(--tr-rose)]">{heading}</h2>
        <p className="text-[13.5px] leading-relaxed text-[var(--tr-fg)]">{error.message}</p>
        {onRetry ? (
          <button type="button" onClick={onRetry} disabled={left > 0} className="tr-btn mt-1">
            <RefreshCw aria-hidden="true" /> {left > 0 ? `Try again in ${left}s` : "Try again"}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="tr-panel px-6 py-14 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <span className="grid size-10 place-items-center rounded-[6px] border border-[var(--tr-line2)] bg-[var(--tr-s2)] text-[var(--tr-mut)]">{icon}</span>
        <h2 className="text-[15px] font-semibold text-[var(--tr-fg)]">{title}</h2>
        {children ? <p className="text-[13.5px] leading-relaxed text-[var(--tr-mut)]">{children}</p> : null}
        {action}
      </div>
    </div>
  )
}

function BackToTop({ visible }: { visible: boolean }) {
  return (
    <button
      type="button"
      aria-label="Back to top"
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
      className={cx("tr-btn tr-btn--icon fixed bottom-5 right-5 z-30 transition-[opacity,transform] duration-300", visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0")}
    >
      <ArrowUp aria-hidden="true" />
    </button>
  )
}

// ─── Hero and search ────────────────────────────────────────────────────────
// Matches in a suggestion are set in heavier type, so it is clear why it is listed.
function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = query
    .split(/\s+/)
    .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .filter(t => t.length > 0)
  if (tokens.length === 0) return <>{text}</>
  const parts = text.split(new RegExp(`(${tokens.join("|")})`, "ig"))
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>))}
    </>
  )
}

// A combobox: type two characters and matching repositories appear under the box while you keep typing (nothing waits
// for the full query). Arrow keys move through them, Enter opens the highlighted one, or runs the full search when
// none is highlighted. The full search replaces the board and pages with Load more, like the trending lists.
function SearchBoxField({
  inputRef,
  text,
  loading,
  expanded,
  listId,
  activeDescendant,
  onTextChange,
  onFocus,
  onKeyDown,
  onClear,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  text: string
  loading: boolean
  expanded: boolean
  listId: string
  activeDescendant?: string
  onTextChange: (value: string) => void
  onFocus: () => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void
  onClear: () => void
}) {
  return (
    <div className="tr-search">
      {loading ? <Spinner size={18} className="text-[var(--tr-ac)]" /> : <Search className="size-[18px] shrink-0 text-[var(--tr-dim)]" aria-hidden="true" />}
      <input
        ref={inputRef}
        id={SEARCH_INPUT_ID}
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendant}
        aria-label="Search GitHub repositories"
        placeholder="Search GitHub repositories"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={100}
        value={text}
        onChange={e => onTextChange(e.target.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
      />
      {text ? (
        <button type="button" onClick={onClear} aria-label="Clear search" className="tr-btn tr-btn--ghost tr-btn--icon tr-btn--sm -mr-1">
          <X aria-hidden="true" />
        </button>
      ) : (
        <span className="tr-kbd" aria-hidden="true">/</span>
      )}
    </div>
  )
}

function SearchBoxAnnouncement({
  show,
  loading,
  error,
  count,
}: {
  show: boolean
  loading: boolean
  error: string
  count: number
}) {
  const message = !show || loading
    ? ""
    : error
      ? "Search failed."
      : count === 0
        ? "No matches."
        : `${count} suggestions. Use the arrow keys to move through them.`

  return <div className="sr-only" role="status" aria-live="polite">{message}</div>
}

function SearchSuggestionMenu({
  listId,
  rows,
  query,
  language,
  active,
  footerIndex,
  loading,
  error,
  onRetry,
  onPick,
  onCommit,
  onActivate,
}: {
  listId: string
  rows: Row[]
  query: string
  language: string
  active: number
  footerIndex: number
  loading: boolean
  error: string
  onRetry: () => void
  onPick: (fullName: string) => void
  onCommit: () => void
  onActivate: (index: number) => void
}) {
  const optionId = (index: number) => `${listId}-o${index}`

  return (
    <div className="tr-pop tr-root" onMouseDown={e => e.preventDefault()}>
      <div id={listId} role="listbox" aria-label="Matching repositories">
        {rows.map((row, index) => (
          <button
            key={row.key}
            id={optionId(index)}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={active === index}
            className="tr-sug"
            onMouseMove={() => active !== index && onActivate(index)}
            onClick={() => onPick(row.fullName)}
          >
            <Avatar src={row.avatar} name={row.owner} size={28} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] text-[var(--tr-mut)]">
                <Highlight text={row.owner} query={query} />
                <span className="text-[var(--tr-dim)]">/</span>
                <span className="text-[var(--tr-fg)]"><Highlight text={row.name} query={query} /></span>
              </span>
              {row.description ? <span className="block truncate text-[12.5px] text-[var(--tr-dim)]">{row.description}</span> : null}
            </span>
            <span className="hidden shrink-0 items-center gap-3 sm:flex">
              {row.language ? <LangLogo name={row.language} size={16} /> : null}
              <span className="tr-num inline-flex items-center gap-1 text-[12.5px] text-[var(--tr-mut)]">
                <Star className="size-3 fill-[var(--tr-amber)] text-[var(--tr-amber)]" aria-hidden="true" />
                {compact(row.stars)}
              </span>
            </span>
          </button>
        ))}

        {loading && rows.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-4 text-[13px] text-[var(--tr-mut)]" role="presentation">
            <Spinner size={14} /> Searching GitHub
          </div>
        ) : null}
        {!loading && !error && rows.length === 0 ? <div className="px-4 py-4 text-[13px] text-[var(--tr-mut)]">No repositories match “{query}”.</div> : null}
        {error ? (
          <div role="alert" className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-[var(--tr-rose)]">
            <span className="min-w-0">{error}</span>
            <button type="button" className="tr-btn tr-btn--sm shrink-0" onClick={onRetry}>Retry</button>
          </div>
        ) : null}

        <button
          id={optionId(footerIndex)}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={active === footerIndex}
          className="tr-sug whitespace-nowrap bg-[var(--tr-wash)]"
          onMouseMove={() => active !== footerIndex && onActivate(footerIndex)}
          onClick={onCommit}
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-[6px] border border-[var(--tr-line2)] text-[var(--tr-mut)]">
            <Search className="size-3.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 truncate whitespace-nowrap text-[13.5px] text-[var(--tr-fg)]">
            See all results for <span className="font-semibold">“{query}”</span>
            {language ? <span className="text-[var(--tr-mut)]"> in {language}</span> : null}
          </span>
          <span className="tr-kbd" aria-hidden="true">Enter</span>
        </button>
      </div>
    </div>
  )
}

function SearchBox({
  committed,
  language,
  onCommit,
  onOpenRepo,
}: {
  committed: string
  language: string
  onCommit: (q: string) => void
  onOpenRepo: (fullName: string) => void
}) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [text, setText] = useState(committed)
  const [lastCommitted, setLastCommitted] = useState(committed)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  // The box follows the address bar: "Back to trending" or a shared link changes the text here too.
  if (committed !== lastCommitted) {
    setLastCommitted(committed)
    setText(committed)
  }

  const suggest = useSuggestions(text, language)
  const query = text.trim()
  const show = open && suggest.active
  const rows = suggest.items.slice(0, 6).map(repo => toRow(repo, 0))
  const footerIndex = rows.length
  const optionId = (index: number) => `${listId}-o${index}`

  const commit = () => {
    if (query.length < 2) return
    onCommit(query)
    setOpen(false)
    setActive(-1)
  }
  const pick = (fullName: string) => {
    setOpen(false)
    setActive(-1)
    onOpenRepo(fullName)
  }
  const clear = () => {
    setText("")
    setActive(-1)
    setOpen(false)
    if (committed) onCommit("")
    inputRef.current?.focus()
  }
  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!suggest.active) return
      event.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      setActive(current => (event.key === "ArrowDown" ? (current + 1) % (rows.length + 1) : current <= 0 ? rows.length : current - 1))
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      if (show && active >= 0 && active < rows.length) pick(rows[active].fullName)
      else commit()
      return
    }
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault()
        setOpen(false)
        setActive(-1)
      } else if (text) {
        event.preventDefault()
        clear()
      }
    }
  }

  return (
    <div
      className="relative w-full max-w-2xl"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <SearchBoxField
        inputRef={inputRef}
        text={text}
        loading={suggest.loading}
        expanded={show}
        listId={listId}
        activeDescendant={show && active >= 0 ? optionId(active) : undefined}
        onTextChange={value => {
          setText(value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onClear={clear}
      />
      <SearchBoxAnnouncement show={show} loading={suggest.loading} error={suggest.error} count={rows.length} />
      {show ? (
        <SearchSuggestionMenu
          listId={listId}
          rows={rows}
          query={query}
          language={language}
          active={active}
          footerIndex={footerIndex}
          loading={suggest.loading}
          error={suggest.error}
          onRetry={suggest.retry}
          onPick={pick}
          onCommit={commit}
          onActivate={setActive}
        />
      ) : null}
    </div>
  )
}

function Hero(props: { committed: string; language: string; onCommit: (q: string) => void; onOpenRepo: (fullName: string) => void }) {
  return (
    <header className="relative pb-6 pt-8">
      <h1 className="os-display os-h2 tr-h1 max-w-[32ch]">Repositories gaining stars</h1>
      <p className="os-lede tr-lede mt-2">A ranked board built from GitHub search. Stars, forks and dates are GitHub&apos;s; growth is worked out from them.</p>
      <div className="mt-5 max-w-[560px]">
        <SearchBox {...props} />
      </div>
    </header>
  )
}

// ─── Filters ────────────────────────────────────────────────────────────────
// Every filter maps to one GitHub search qualifier and is applied by GitHub, so the list is never a filtered
// slice of a slice. They apply as you choose; clicks that come quickly send one request (see useRepoList).
// Each group shows its current choice on the right, in the accent when it differs from the default.
function FilterGroup({ title, value, changed, children }: { title: string; value?: string; changed?: boolean; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 border-0 border-t border-[var(--tr-line)] p-0 pt-5 first:border-t-0 first:pt-0">
      <legend className="mb-2.5 flex w-full items-center justify-between gap-3 p-0">
        <span className="tr-kicker">{title}</span>
        {value ? <span className={cx("min-w-0 truncate text-[12px]", changed ? "text-[var(--tr-ac)]" : "text-[var(--tr-dim)]")}>{value}</span> : null}
      </legend>
      {children}
    </fieldset>
  )
}

function LanguagePickerOptions({
  value,
  list,
  pinned,
  custom,
  selectedVisible,
  disabled,
  onChange,
}: {
  value: string
  list: readonly string[]
  pinned: string
  custom: string
  selectedVisible: boolean
  disabled?: boolean
  onChange: (language: string) => void
}) {
  const tab = (checked: boolean, first = false) => (checked || (first && !selectedVisible) ? 0 : -1)

  return (
    <>
      <button type="button" role="radio" aria-checked={value === ""} tabIndex={tab(value === "", true)} data-roving="" disabled={disabled} className="tr-pick col-span-2" onClick={() => onChange("")}>
        <span className="grid size-4 place-items-center text-[var(--tr-mut)]" aria-hidden="true"><Code2 className="size-3.5" /></span>
        Any language
        {value === "" ? <Check className="ml-auto size-3.5 text-[var(--tr-ac)]" aria-hidden="true" /> : null}
      </button>
      {pinned ? (
        <button type="button" role="radio" aria-checked tabIndex={0} data-roving="" disabled={disabled} className="tr-pick col-span-2" onClick={() => onChange(pinned)}>
          <LangLogo name={pinned} size={16} />
          <span className="truncate">{pinned}</span>
          <Check className="ml-auto size-3.5 text-[var(--tr-ac)]" aria-hidden="true" />
        </button>
      ) : null}
      {list.map(name => (
        <button key={name} type="button" role="radio" aria-checked={value === name} tabIndex={tab(value === name)} data-roving="" disabled={disabled} className="tr-pick" onClick={() => onChange(name)}>
          <LangLogo name={name} size={16} />
          <span className="truncate">{name}</span>
          {value === name ? <Check className="ml-auto size-3.5 shrink-0 text-[var(--tr-ac)]" aria-hidden="true" /> : null}
        </button>
      ))}
      {custom ? (
        <button type="button" role="radio" aria-checked={value === custom} tabIndex={tab(value === custom)} data-roving="" disabled={disabled} className="tr-pick col-span-2" onClick={() => onChange(custom)}>
          <LangLogo name={custom} size={16} />
          <span className="truncate">Use “{custom}”</span>
        </button>
      ) : null}
      {list.length === 0 && !custom ? <p className="col-span-2 px-2 py-3 text-[12.5px] leading-relaxed text-[var(--tr-dim)]">No language matches. A name can use letters, numbers and # + . -</p> : null}
    </>
  )
}

function LanguagePicker({ value, onChange, disabled }: { value: string; onChange: (language: string) => void; disabled?: boolean }) {
  const [text, setText] = useState("")
  const t = text.trim().toLowerCase()
  const list = t ? LANGUAGES.filter(l => l.toLowerCase().includes(t)) : [...LANGUAGES]
  // GitHub knows far more languages than the list. A typed name that is allowed (letters, numbers, # + . -) can be used as it is.
  const typed = text.trim()
  const custom = typed && LANGUAGE_PATTERN.test(typed) && !LANGUAGES.some(l => l.toLowerCase() === typed.toLowerCase()) ? typed : ""
  const pinned = value && !(LANGUAGES as readonly string[]).includes(value) && value !== custom ? value : ""
  const selectedVisible = value === "" || list.some(l => l === value) || value === custom || value === pinned

  return (
    <div className={cx(disabled && "opacity-50")}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--tr-dim)]" aria-hidden="true" />
        <input type="text" className="tr-input" placeholder="Find a language" aria-label="Find a language" value={text} onChange={e => setText(e.target.value)} maxLength={30} autoComplete="off" spellCheck={false} disabled={disabled} />
      </div>
      <div role="radiogroup" aria-label="Language" onKeyDown={rovingKeyDown} className="tr-scroll mt-2 grid max-h-[252px] grid-cols-2 gap-1 overflow-y-auto rounded-[6px] border border-[var(--tr-line)] bg-[var(--tr-bg)]/60 p-1">
        <LanguagePickerOptions
          value={value}
          list={list}
          pinned={pinned}
          custom={custom}
          selectedVisible={selectedVisible}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
    </div>
  )
}

function FilterPanel({
  values,
  onChange,
  searchActive,
}: {
  values: ListFilters
  onChange: (patch: Partial<ListFilters>) => void
  searchActive: boolean
}) {
  // While a search is showing, only the language filter applies; the rest belong to the trending lists.
  const lists = searchActive
  const mode = MODES.find(m => m.value === values.mode)
  const window = WINDOWS.find(w => w.value === values.windowKey)
  return (
    <div className="space-y-5">
      {searchActive ? (
        <p className="rounded-[6px] border border-[var(--tr-line2)] bg-[var(--tr-ac-wash)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[var(--tr-mut)]">
          A search looks through every public repository. Only the language filter applies to it.
        </p>
      ) : null}

      <FilterGroup title="Ranking" value={mode?.label} changed={values.mode !== DEFAULT_PARAMS.mode}>
        <div role="radiogroup" aria-label="Ranking" onKeyDown={rovingKeyDown} className="grid grid-cols-2 gap-2">
          {MODES.map(m => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={values.mode === m.value}
              tabIndex={values.mode === m.value ? 0 : -1}
              data-roving=""
              disabled={lists}
              onClick={() => onChange({ mode: m.value })}
              className="tr-opt flex-col !items-start !gap-2.5 !p-3"
            >
              <span className="flex w-full items-center justify-between">
                <m.icon className={cx("size-4", values.mode === m.value ? "text-[var(--tr-ac)]" : "text-[var(--tr-mut)]")} aria-hidden="true" />
                {values.mode === m.value ? <Check className="size-3.5 text-[var(--tr-ac)]" aria-hidden="true" /> : null}
              </span>
              <span>
                <span className="block text-[13.5px] font-semibold text-[var(--tr-fg)]">{m.label}</span>
                <span className="block text-[12px] leading-snug text-[var(--tr-dim)]">{m.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup title="Created within" value={values.mode === "recent" ? window?.label : "New only"} changed={values.mode === "recent" && values.windowKey !== DEFAULT_PARAMS.windowKey}>
        <Seg
          label="Created within"
          value={values.windowKey}
          disabled={lists || values.mode !== "recent"}
          onChange={windowKey => onChange({ windowKey })}
          options={WINDOWS.map(w => ({ value: w.value, label: w.label, title: `Created in the last ${w.label}, at least ${w.minStars} stars` }))}
        />
      </FilterGroup>

      <FilterGroup title="Minimum stars" value={values.stars ? STAR_FLOORS.find(s => s.value === values.stars)?.label : "Auto"} changed={values.stars !== ""}>
        <Seg
          className="tr-seg--dense"
          label="Minimum stars"
          value={values.stars}
          disabled={lists}
          onChange={stars => onChange({ stars })}
          options={STAR_FLOORS.map(s => ({ value: s.value, label: s.label, title: s.text }))}
        />
      </FilterGroup>

      <FilterGroup title="Updated" value={PUSHED.find(p => p.value === values.pushed)?.label} changed={values.pushed !== ""}>
        <Seg
          className="tr-seg--dense"
          label="Updated"
          value={values.pushed}
          disabled={lists}
          onChange={pushed => onChange({ pushed })}
          options={PUSHED.map(p => ({ value: p.value, label: p.label, title: p.text }))}
        />
      </FilterGroup>

      <FilterGroup title="Language" value={values.language || "Any"} changed={values.language !== ""}>
        <LanguagePicker value={values.language} onChange={language => onChange({ language })} />
      </FilterGroup>

      <FilterGroup title="Options">
        <Toggle checked={values.hideArchived} disabled={lists} onChange={hideArchived => onChange({ hideArchived })} label="Hide archived" hint="Skip read-only repositories" icon={<Archive aria-hidden="true" />} />
      </FilterGroup>
    </div>
  )
}

// Below 1280px the filters open in a drawer from the left; from 1280px they sit in a rail on the left of the page.
function FiltersSheet({
  open,
  onOpenChange,
  trigger,
  values,
  onChange,
  onReset,
  canReset,
  activeCount,
  searchActive,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactNode
  values: ListFilters
  onChange: (patch: Partial<ListFilters>) => void
  onReset: () => void
  canReset: boolean
  activeCount: number
  searchActive: boolean
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* A real trigger lets Radix hand focus back to the button when the sheet closes. */}
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="tr-root tr-sheet gap-0 border-[var(--tr-line2)] bg-[var(--tr-bg)] p-0 text-[var(--tr-fg)]"
        style={{ width: "min(100vw - 24px, 400px)", maxWidth: "none" }}
      >
        <SheetHeader className="flex-row items-center justify-between gap-3 border-b border-[var(--tr-line)] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-[6px] border border-[var(--tr-line2)] bg-[var(--tr-s2)] text-[var(--tr-ac)]">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <SheetTitle className="text-[14px] font-semibold tracking-tight text-[var(--tr-fg)]">Filters</SheetTitle>
              <SheetDescription className="mt-0.5 text-[12.5px] text-[var(--tr-mut)]">{activeCount > 0 ? `${activeCount} applied, as you choose` : "Applied as you choose"}</SheetDescription>
            </div>
          </div>
          <SheetClose asChild>
            <button type="button" aria-label="Close filters" className="tr-btn tr-btn--ghost tr-btn--icon">
              <X aria-hidden="true" />
            </button>
          </SheetClose>
        </SheetHeader>
        <div className="tr-scroll min-h-0 flex-1 overflow-y-auto p-4">
          <FilterPanel values={values} onChange={onChange} searchActive={searchActive} />
        </div>
        <div className="flex items-center gap-2 border-t border-[var(--tr-line)] p-4">
          <button type="button" className="tr-btn" onClick={onReset} disabled={!canReset}>
            <RotateCcw aria-hidden="true" /> Reset
          </button>
          <SheetClose asChild>
            <button type="button" className="tr-btn tr-btn--primary flex-1">
              Done
            </button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// What is currently narrowing the list, each with an x. "Clear all" resets them together.
function ActiveFilters({ values, onChange, onReset }: { values: ListFilters; onChange: (patch: Partial<ListFilters>) => void; onReset: () => void }) {
  const chips: Array<{ key: string; label: string; icon?: ReactNode; clear: () => void }> = []
  if (values.mode === "recent" && values.windowKey !== DEFAULT_PARAMS.windowKey) {
    chips.push({ key: "window", label: `Created in ${WINDOWS.find(w => w.value === values.windowKey)?.label ?? ""}`, clear: () => onChange({ windowKey: DEFAULT_PARAMS.windowKey }) })
  }
  if (values.language) chips.push({ key: "lang", label: values.language, icon: <LangLogo name={values.language} size={14} />, clear: () => onChange({ language: "" }) })
  if (values.stars) chips.push({ key: "stars", label: STAR_FLOORS.find(s => s.value === values.stars)?.text ?? "", icon: <Star className="size-3 fill-[var(--tr-amber)] text-[var(--tr-amber)]" aria-hidden="true" />, clear: () => onChange({ stars: "" }) })
  if (values.pushed) chips.push({ key: "pushed", label: PUSHED.find(p => p.value === values.pushed)?.text ?? "", icon: <Clock3 className="size-3 text-[var(--tr-mut)]" aria-hidden="true" />, clear: () => onChange({ pushed: "" }) })
  if (values.hideArchived) chips.push({ key: "archived", label: "Archived hidden", clear: () => onChange({ hideArchived: false }) })
  if (chips.length === 0) return null
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Active filters">
      {chips.map(c => (
        <button key={c.key} type="button" className="tr-chip-btn tr-fade" onClick={c.clear} aria-label={`Remove filter: ${c.label}`}>
          {c.icon}
          {c.label}
          <span className="x" aria-hidden="true">
            <X className="size-3" />
          </span>
        </button>
      ))}
      {chips.length > 1 ? (
        <button type="button" className="tr-btn tr-btn--ghost tr-btn--sm" onClick={onReset}>
          Clear all
        </button>
      ) : null}
    </div>
  )
}

// ─── Sort and view ──────────────────────────────────────────────────────────
function dirOptions(sort: SortKey): ReadonlyArray<{ value: Dir; label: string }> {
  if (sort === "name") return [{ value: "asc", label: "A to Z" }, { value: "desc", label: "Z to A" }]
  if (sort === "created" || sort === "pushed") return [{ value: "desc", label: "Newest first" }, { value: "asc", label: "Oldest first" }]
  return [{ value: "desc", label: "High to low" }, { value: "asc", label: "Low to high" }]
}

const MENU_CLASS = "tr-root w-[300px] rounded-[6px] border border-[var(--tr-line2)] bg-[var(--tr-s2)] p-1.5 text-[var(--tr-fg)] shadow-[0_28px_60px_-16px_rgba(0,0,0,.85)]"
const MENU_ITEM = "cursor-pointer items-start gap-3 rounded-[6px] py-2 pl-2.5 pr-8 text-[var(--tr-fg)] focus:bg-[var(--tr-s3)] focus:text-[var(--tr-fg)]"

function SortMenu({ sort, dir, onChange, partial }: { sort: SortKey; dir: Dir; onChange: (patch: Partial<Pick<Params, "sort" | "dir">>) => void; partial: boolean }) {
  const current = SORTS.find(s => s.value === sort) ?? SORTS[0]
  const order = dirOptions(sort).find(o => o.value === dir)?.label ?? ""
  return (
    // Not modal: the page stays reachable and keeps its scrollbar, so nothing shifts when the menu opens.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className="tr-btn">
          <current.icon className="text-[var(--tr-mut)]" aria-hidden="true" />
          {/* The word "Sort" is only drawn from 640px, but a screen reader always hears it, with the order after the name. */}
          <span className="text-[var(--tr-dim)] max-sm:sr-only">Sort</span>{" "}
          <span>{current.label}</span>
          {dir === "desc" ? <ArrowDown className="!size-3 text-[var(--tr-ac)]" aria-hidden="true" /> : <ArrowUp className="!size-3 text-[var(--tr-ac)]" aria-hidden="true" />}
          <span className="sr-only">, {order}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className={MENU_CLASS}>
        <div className="px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-[var(--tr-dim)]">Sort by</div>
        <DropdownMenuRadioGroup value={sort} onValueChange={value => { const s = value as SortKey; onChange({ sort: s, dir: defaultDir(s) }) }}>
          {SORTS.map(s => (
            <DropdownMenuRadioItem key={s.value} value={s.value} className={MENU_ITEM}>
              <s.icon className="mt-0.5 size-4 shrink-0 text-[var(--tr-mut)]" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-medium leading-tight">{s.label}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-[var(--tr-dim)]">{s.hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <div className="mx-1 my-1.5 h-px bg-[var(--tr-line)]" />
        <div className="px-2.5 pb-1 pt-1 text-[12px] font-medium text-[var(--tr-dim)]">Order</div>
        <DropdownMenuRadioGroup value={dir} onValueChange={value => onChange({ dir: value as Dir })}>
          {dirOptions(sort).map(o => (
            <DropdownMenuRadioItem key={o.value} value={o.value} className={cx(MENU_ITEM, "items-center")}>
              {o.value === "desc" ? <ArrowDown className="size-4 shrink-0 text-[var(--tr-mut)]" aria-hidden="true" /> : <ArrowUp className="size-4 shrink-0 text-[var(--tr-mut)]" aria-hidden="true" />}
              <span className="text-[13.5px] font-medium">{o.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {partial ? <p className="px-2.5 pb-1.5 pt-2 text-[12px] leading-snug text-[var(--tr-dim)]">Orders the repositories loaded so far. Load more to bring in the next ones.</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ViewToggle({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <Seg
      label="Layout"
      value={view}
      onChange={onChange}
      options={[
        { value: "board", label: <span className="inline-flex items-center gap-1.5"><Rows3 className="size-3.5" aria-hidden="true" /><span className="hidden sm:inline">Board</span><span className="sr-only sm:hidden">Board</span></span>, title: "Board: a table with a column per figure" },
        { value: "cards", label: <span className="inline-flex items-center gap-1.5"><LayoutGrid className="size-3.5" aria-hidden="true" /><span className="hidden sm:inline">Cards</span><span className="sr-only sm:hidden">Cards</span></span>, title: "Cards: the same figures, stacked" },
      ]}
    />
  )
}

// ─── Overview: numbers and charts for the repositories on screen ────────────
// The tiles, the leaders chart and the language split are computed from the loaded rows (GitHub's stars, forks, creation
// date and language); they make no request. "Over time" is the one exception: it reads the star history of the five
// most-starred repositories, only when it is chosen. Each chart has a plain-words summary for screen readers, and the
// board below lists the same repositories.

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function StatTile({ label, value, format, text, detail, onDetail }: { label: string; value?: number; format?: (n: number) => string; text?: string; detail: ReactNode; onDetail?: () => void }) {
  const shown = useCountUp(value ?? 0)
  // A line that can be cut short keeps its full text in a title.
  const full = typeof detail === "string" ? detail : undefined
  return (
    <div className="tr-panel min-w-0 px-4 py-3.5">
      <div className="tr-label">{label}</div>
      <div className="tr-num mt-1.5 truncate text-[22px] font-semibold leading-none tracking-[-0.02em] text-[var(--tr-fg)]">{text ?? (format ? format(shown) : Math.round(shown))}</div>
      <div className={cx("mt-2 min-h-[18px] text-[12.5px] leading-snug text-[var(--tr-mut)]", onDetail ? "truncate" : "[overflow-wrap:anywhere]")} title={onDetail ? full : undefined}>
        {onDetail ? (
          <button type="button" onClick={onDetail} className="tr-link max-w-full truncate text-left" title={full}>
            {detail}
          </button>
        ) : (
          detail
        )}
      </div>
    </div>
  )
}

function StatTiles({ rows, now, onOpen }: { rows: Row[]; now: number; onOpen: (key: string) => void }) {
  const totalStars = rows.reduce((sum, r) => sum + r.stars, 0)
  const fastest = rows.reduce<Row | null>((best, r) => (r.pace !== null && (best === null || r.pace > (best.pace ?? 0)) ? r : best), null)
  const ages = rows.flatMap(r => (r.ageDays === null ? [] : [r.ageDays]))
  const medianAge = median(ages)
  const week = rows.filter(r => r.pushedAt && now - Date.parse(r.pushedAt) <= 7 * DAY_MS).length
  const stale = rows.filter(r => r.pushedAt && now - Date.parse(r.pushedAt) > 180 * DAY_MS).length
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatTile label="Stars combined" value={totalStars} format={n => compact(n)} detail={`across ${plural(rows.length, "repository", "repositories")}`} />
      <StatTile
        label="Fastest growing"
        value={fastest?.pace ?? 0}
        format={n => (fastest ? `+${formatPace(n)}/day` : "n/a")}
        detail={fastest ? fastest.fullName : "No data"}
        onDetail={fastest ? () => onOpen(fastest.key) : undefined}
      />
      <StatTile label="Median age" text={medianAge === null ? "n/a" : formatAge(medianAge)} detail={ages.length ? `from ${formatAge(Math.min(...ages))} to ${formatAge(Math.max(...ages))}` : "No data"} />
      <StatTile label="Pushed this week" value={week} format={n => `${Math.round(n)} of ${rows.length}`} detail={stale > 0 ? `${stale} not touched in 6 months` : "None idle for 6 months"} />
    </div>
  )
}

// ─── Leaders ────────────────────────────────────────────────────────────────
// The ten biggest of the loaded repositories by one figure, as horizontal bars. Choosing another figure re-orders the rows:
// each one glides to its new place (the Web Animations API, from where it was to where it is) while its bar grows or
// shrinks. Hover or focus pins a repository and lights the same row on the board. Below 520px the chart is two lines
// per repository (name and figure, then the bar) so a name is never cut to a few letters.
type Metric = "stars" | "pace" | "forks"
const METRICS: ReadonlyArray<{ value: Metric; label: string; title: string; read: (r: Row) => number | null; text: (n: number) => string }> = [
  { value: "stars", label: "Stars", title: "Total stars on GitHub", read: r => r.stars, text: n => compact(n) },
  { value: "pace", label: "Per day", title: "Stars gained per day since it was created, an average", read: r => r.pace, text: n => `+${formatPace(n)}` },
  { value: "forks", label: "Forks", title: "Copies other people made", read: r => r.forks, text: n => compact(n) },
]
const LEADER_COUNT = 10
const LEADER_ROW = 34
const STACK_AT = 520 // px of chart width, the same number as the @container rule in the CSS
const STACK_ROW = 58

function LeaderTooltip({ row, now }: { row: Row | null; now: number }) {
  if (!row) return null
  return (
    <>
      <div className="flex items-center gap-2">
        <LangLogo name={row.language} size={16} />
        <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--tr-fg)]">{row.fullName}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-[var(--tr-dim)]">Stars</dt>
        <dd className="tr-num text-right text-[var(--tr-fg)]">{grouped(row.stars)}</dd>
        <dt className="text-[var(--tr-dim)]">Per day</dt>
        <dd className="tr-num text-right text-[var(--tr-fg)]">{row.pace === null ? "n/a" : `+${formatPace(row.pace)}`}</dd>
        <dt className="text-[var(--tr-dim)]">Forks</dt>
        <dd className="tr-num text-right text-[var(--tr-fg)]">{grouped(row.forks)}</dd>
        <dt className="text-[var(--tr-dim)]">Age</dt>
        <dd className="tr-num text-right text-[var(--tr-fg)]">{row.createdAt ? `${formatAge(row.ageDays)}, ${formatDate(Date.parse(row.createdAt))}` : "unknown"}</dd>
        <dt className="text-[var(--tr-dim)]">Updated</dt>
        <dd className="tr-num text-right text-[var(--tr-fg)]">{timeAgo(row.pushedAt, now)}</dd>
      </dl>
      <div className="mt-2 border-t border-[var(--tr-line)] pt-2 text-[12px] text-[var(--tr-dim)]">Click to open details</div>
    </>
  )
}

function Leaders({ m, rows, hotKey, onHot, onOpen, now }: { m: (typeof METRICS)[number]; rows: Row[]; hotKey: string | null; onHot: (key: string | null) => void; onOpen: (key: string) => void; now: number }) {
  const metric = m.value
  const reduce = useReducedMotion()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [tip, setTip] = useState<{ key: string; x: number } | null>(null)
  const rowRefs = useRef(new Map<string, HTMLElement>())
  const tops = useRef(new Map<string, number>())

  const ranked = useMemo(
    () =>
      rows
        .flatMap(r => {
          const v = m.read(r)
          return v === null || !(v > 0) ? [] : [{ row: r, v }]
        })
        .sort((a, b) => b.v - a.v)
        .slice(0, LEADER_COUNT),
    [rows, m]
  )
  const ticks = useMemo(() => niceTicks(ranked[0]?.v ?? 0, 4), [ranked])
  const top = ticks[ticks.length - 1] || 1

  // FLIP: after each render, a row that moved is shown where it was and let go, so it glides to where it is now.
  useLayoutEffect(() => {
    const next = new Map<string, number>()
    rowRefs.current.forEach((el, key) => next.set(key, el.offsetTop))
    if (!reduce) {
      next.forEach((offset, key) => {
        const was = tops.current.get(key)
        const el = rowRefs.current.get(key)
        if (el && was !== undefined && Math.abs(was - offset) > 1) el.animate([{ transform: `translateY(${was - offset}px)` }, { transform: "translateY(0)" }], { duration: 650, easing: "cubic-bezier(.22,1,.36,1)" })
      })
    }
    tops.current = next
  })

  const hot = tip?.key ?? hotKey
  const tipRow = tip ? ranked.find(x => x.row.key === tip.key) : null
  const tipIndex = tipRow ? ranked.indexOf(tipRow) : -1
  const rowH = width > 0 && width <= STACK_AT ? STACK_ROW : LEADER_ROW
  const tipLeft = tip ? (tip.x > width - 270 ? Math.max(8, tip.x - 252) : tip.x + 16) : 0
  const tipTop = tipIndex >= 0 ? clamp(tipIndex * rowH - 40, 0, Math.max(0, ranked.length * rowH - 170)) : 0

  const point = (key: string, e: ReactPointerEvent<HTMLElement>) => {
    const box = ref.current?.getBoundingClientRect()
    setTip({ key, x: box ? e.clientX - box.left : 0 })
    onHot(key)
  }
  const leave = () => {
    setTip(null)
    onHot(null)
  }

  return (
    <div>
      <div
        ref={ref}
        className="tr-lead relative select-none"
        role="group"
        aria-label={`The ${ranked.length} biggest repositories by ${m.label.toLowerCase()}. The board below lists the same repositories.`}
        onKeyDown={rovingKeyDown}
      >
        <div className="tr-lead-rows relative" style={{ minHeight: `calc(var(--rh) * ${ranked.length})` }}>
          <div className="tr-lead-grid" aria-hidden="true">
            {ticks.map(t => (
              <i key={t} style={{ left: `${(t / top) * 100}%` }} />
            ))}
          </div>
          {ranked.map(({ row, v }, i) => (
            <button
              key={row.key}
              ref={el => {
                if (el) rowRefs.current.set(row.key, el)
                else rowRefs.current.delete(row.key)
              }}
              type="button"
              data-roving=""
              tabIndex={i === 0 ? 0 : -1}
              data-on={hot === row.key ? "" : undefined}
              className="tr-lead-row tr-f"
              aria-label={`${i + 1}. ${row.fullName}: ${m.text(v)} ${m.value === "stars" ? "stars" : m.value === "forks" ? "forks" : "stars a day"}. Open details.`}
              onClick={() => onOpen(row.key)}
              onPointerMove={e => point(row.key, e)}
              onPointerLeave={e => e.pointerType === "mouse" && leave()}
              onFocus={() => {
                setTip({ key: row.key, x: Math.min(width * 0.5, 200) })
                onHot(row.key)
              }}
              onBlur={leave}
            >
              {/* The {" "} gaps are not drawn inside a flex or grid box. They give assistive tech and voice control the same word
                  breaks the aria-label has (WCAG 2.5.3, Label in Name). The figure does not count up for the same reason: the text
                  must always say what the label says. A long owner is capped, so the name is never clipped away completely. */}
              <span className="flex min-w-0 items-center gap-2.5 pl-2 pr-3">
                <span className="tr-num w-4 shrink-0 text-right text-[12px] text-[var(--tr-dim)]">{i + 1}</span>{" "}
                <Avatar src={row.avatar} name={row.owner} size={20} />{" "}
                <span className="flex min-w-0 items-baseline text-[13px]">
                  <span className="max-w-[75%] shrink-0 truncate text-[var(--tr-dim)]">{row.owner}/</span>
                  <span className="min-w-[2ch] truncate font-medium text-[var(--tr-fg)]">{row.name}</span>
                </span>
              </span>{" "}
              <span className="tr-lead-track" aria-hidden="true">
                <i className="tr-bar tr-lead-bar" style={cssVars({ "--w": clamp(v / top, 0.01, 1), "--i": i })} />
              </span>{" "}
              <span className="tr-num pr-2 text-right text-[13px] font-semibold text-[var(--tr-fg)]">
                {m.text(v)}
              </span>
            </button>
          ))}
        </div>
        <div className="tr-lead-ticks relative mt-1 h-5" style={{ marginLeft: "var(--lw)", marginRight: "var(--vw)" }} aria-hidden="true">
          {ticks.map(t => (
            <span key={t} className="tr-num absolute top-0 -translate-x-1/2 text-[11px] text-[var(--tr-dim)]" style={{ left: `${(t / top) * 100}%` }}>
              {formatTick(t)}
            </span>
          ))}
        </div>

        <div className="tr-tip" data-off={tipRow ? undefined : ""} style={{ left: 0, top: 0, transform: `translate(${tipLeft}px, ${tipTop}px)` }} aria-hidden="true">
<LeaderTooltip row={tipRow?.row ?? null} now={now} />
        </div>
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-[var(--tr-dim)]">
        {ranked.length < rows.length ? `The ${ranked.length} biggest of ${rows.length} loaded repositories` : "The loaded repositories"} by {m.label.toLowerCase()}.
        {metric === "pace" ? " Per day is stars divided by age: an average since creation, not a recent rate." : ""}
      </p>
    </div>
  )
}

// ─── Growth over time ───────────────────────────────────────────────────────
// The star history of the five most-starred repositories on one chart, read from GitHub's dated star list (the same
// route as the details panel, at most two at a time). Lines draw in as each repository's history arrives.
// Checked with the dataviz validator against the chart surface (#101010): all inside the dark lightness band, chroma above the floor, worst neighbour
// pair 15.8 apart for colour-blind readers and 23.3 for everyone else, every colour 5.1:1 or better. Amber is the page accent stepped down into the band;
// no green, to keep the page rule. Violet and blue are not neighbours because protan readers see them nearly alike.
const SERIES_COLORS = ["#c69608", "#9887ef", "#eb6263", "#338ced", "#e24d8b"]
const TIME_H = 300
const TM = { t: 14, r: 16, b: 28, l: 48 }
const TIME_STEPS_COUNT = 60

type GrowthSeries = {
  row: Row
  color: string
  sh: NonNullable<History["starHistory"]>
  points: StarPoint[]
}
type GrowthReading = { s: GrowthSeries; n: number }

function GrowthHistorySvg({
  width, series, yTicks, xTicks, step, sx, sy, baseY, at, readings, tipX,
}: {
  width: number
  series: GrowthSeries[]
  yTicks: number[]
  xTicks: number[]
  step: number
  sx: (time: number) => number
  sy: (stars: number) => number
  baseY: number
  at: number | null
  readings: GrowthReading[]
  tipX: number
}) {
  if (width <= 0 || series.length === 0) return null
  return (
    <svg width={width} height={TIME_H} className="tr-chart absolute inset-0" aria-hidden="true">
      {yTicks.map(v => (
        <g key={v}>
          <line className="tr-grid" x1={TM.l} x2={width - TM.r} y1={sy(v)} y2={sy(v)} />
          <text className="tr-tick" x={TM.l - 8} y={sy(v) + 4} textAnchor="end">{formatTick(v)}</text>
        </g>
      ))}
      {xTicks.map(t => {
        const x = sx(t)
        return <text key={t} className="tr-tick" x={x} y={TIME_H - 8} textAnchor={x < TM.l + 18 ? "start" : x > width - TM.r - 18 ? "end" : "middle"}>{timeLabel(t, step)}</text>
      })}
      <line className="tr-axis" x1={TM.l} x2={width - TM.r} y1={baseY} y2={baseY} />
      {series.map(s => {
        const pts = s.points.map(p => [sx(p.t), sy(p.n)] as const)
        const solid = s.sh.limited ? pts.slice(0, -1) : pts
        const faded = at !== null && !readings.some(r => r.s === s)
        return (
          <g key={s.row.key} className="tr-wipe" opacity={faded ? 0.35 : 1}>
            <path d={monotonePath(solid)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {s.sh.limited ? <line x1={pts[pts.length - 2][0]} y1={pts[pts.length - 2][1]} x2={pts[pts.length - 1][0]} y2={pts[pts.length - 1][1]} stroke={s.color} strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" /> : null}
          </g>
        )
      })}
      {at !== null ? (
        <g>
          <line x1={tipX} x2={tipX} y1={TM.t} y2={baseY} stroke="rgba(239,239,239,.35)" strokeDasharray="2 3" />
          {readings.map(r => <circle key={r.s.row.key} cx={tipX} cy={sy(r.n)} r="4.5" fill="var(--tr-bg)" stroke={r.s.color} strokeWidth="2" />)}
        </g>
      ) : null}
    </svg>
  )
}

function GrowthHistoryEmptyState({ pending }: { pending: boolean }) {
  return (
    <div className="absolute inset-0 grid place-items-center text-center">
      {pending ? (
        <div className="flex flex-col items-center gap-3 px-6">
          <Spinner size={20} className="text-[var(--tr-ac)]" />
          <p className="max-w-sm text-[13px] leading-relaxed text-[var(--tr-mut)]">Reading the star history of the five most-starred repositories. Large ones take a few seconds each.</p>
        </div>
      ) : (
        <p className="max-w-sm px-6 text-[13px] leading-relaxed text-[var(--tr-mut)]">GitHub wouldn’t return star dates for these repositories just now. Try again in a moment, or open one for its own history.</p>
      )}
    </div>
  )
}

function GrowthHistoryTooltip({ at, readings, spanDays, tipLeft, height }: {
  at: number | null
  readings: GrowthReading[]
  spanDays: number
  tipLeft: number
  height: number
}) {
  const visible = at !== null && readings.length > 0
  return (
    <div className="tr-tip" data-off={visible ? undefined : ""} style={{ left: 0, top: 0, transform: `translate(${tipLeft}px, ${clamp(TM.t + 6, 4, height - 40 - readings.length * 22)}px)` }} aria-hidden="true">
      {visible ? (
        <>
          <div className="text-[12.5px] font-semibold text-[var(--tr-fg)]">{formatMoment(at, spanDays)}</div>
          <ul className="mt-1.5 space-y-1">
            {readings.map(r => (
              <li key={r.s.row.key} className="flex items-center gap-2">
                <i aria-hidden="true" className="size-2 shrink-0 rounded-[2px]" style={{ background: r.s.color }} />
                <span className="min-w-0 flex-1 truncate text-[var(--tr-mut)]">{r.s.row.name}</span>
                <span className="tr-num text-[var(--tr-fg)]">{grouped(r.n)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}

function GrowthHistoryLegend({ top, parts, series, onOpen }: {
  top: Row[]
  parts: { data: History | null; loading: boolean; error: FeedError | null }[]
  series: GrowthSeries[]
  onOpen: (key: string) => void
}) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2" aria-label="Repositories in the chart">
      {top.map((row, index) => {
        const part = parts[index]
        const ok = series.some(s => s.row === row)
        return (
          <li key={row.key} className="min-w-0">
            <button type="button" className="tr-f flex max-w-full items-center gap-2 rounded text-left text-[12.5px] text-[var(--tr-mut)] hover:text-[var(--tr-fg)]" onClick={() => onOpen(row.key)} title={`Open details for ${row.fullName}`}>
              <i aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: SERIES_COLORS[index] }} />
              <span className="min-w-0 truncate">{row.fullName}</span>
              <span className="tr-num shrink-0 text-[var(--tr-dim)]">{compact(row.stars)}</span>
              {part?.loading ? <Spinner size={12} /> : !ok ? <span className="shrink-0 text-[var(--tr-dim)]">no dates</span> : null}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function searchPartSettled(part: { data: History | null; error: FeedError | null }) {
  return part.data !== null || part.error !== null
}

function useGrowthHistory(top: Row[]) {
  const h0 = useRepoPart<History>(historyCache, "history", top[0]?.fullName ?? "", top.length > 0)
  const h1 = useRepoPart<History>(historyCache, "history", top[1]?.fullName ?? "", top.length > 1)
  const h2 = useRepoPart<History>(historyCache, "history", top[2]?.fullName ?? "", top.length > 2 && searchPartSettled(h0))
  const h3 = useRepoPart<History>(historyCache, "history", top[3]?.fullName ?? "", top.length > 3 && searchPartSettled(h1))
  const h4 = useRepoPart<History>(historyCache, "history", top[4]?.fullName ?? "", top.length > 4 && searchPartSettled(h2))
  const parts = [h0, h1, h2, h3, h4].slice(0, top.length)
  const series: GrowthSeries[] = top.flatMap((row, index) => {
    const history = parts[index]?.data?.starHistory
    return history && history.points.length >= 2 ? [{ row, color: SERIES_COLORS[index], sh: history, points: history.points }] : []
  })
  return { parts, series, pending: parts.some(part => part.loading) }
}

function buildGrowthChartModel(series: GrowthSeries[], now: number, width: number, cursor: number | null) {
  const pw = Math.max(0, width - TM.l - TM.r)
  const ph = TIME_H - TM.t - TM.b
  const t0 = series.length ? Math.min(...series.map(item => item.points[0].t)) : now
  const t1 = Math.max(now, ...series.map(item => item.points[item.points.length - 1].t))
  const yTicks = niceTicks(Math.max(0, ...series.map(item => item.points[item.points.length - 1].n)), 4)
  const yMax = yTicks[yTicks.length - 1] || 1
  const sx = (time: number) => TM.l + (t1 === t0 ? 0 : ((time - t0) / (t1 - t0)) * pw)
  const sy = (stars: number) => TM.t + ph - (stars / yMax) * ph
  const baseY = TM.t + ph
  const { ticks: xTicks, step } = timeTicks(t0, t1, Math.max(2, Math.floor(pw / 84)))
  const at = cursor === null ? null : t0 + ((t1 - t0) * cursor) / TIME_STEPS_COUNT
  const spanDays = (t1 - t0) / DAY_MS
  const readings: GrowthReading[] = at === null
    ? []
    : series
        .filter(item => at >= item.points[0].t)
        .map(item => ({ s: item, n: starsAt(item.points, at) }))
        .sort((a, b) => b.n - a.n)
  const tipX = at === null ? 0 : sx(at)
  const tipLeft = tipX > width - 270 ? tipX - 252 : tipX + 14
  const valueText = at === null
    ? `Star history of ${series.length} repositories`
    : `${formatMoment(at, spanDays)}: ${readings.map(item => `${item.s.row.fullName} ${grouped(item.n)} stars`).join(", ")}`
  const anyLimited = series.some(item => item.sh.limited)
  return { pw, ph, t0, t1, yTicks, yMax, sx, sy, baseY, xTicks, step, at, spanDays, readings, tipX, tipLeft, valueText, anyLimited }
}

function GrowthOverTime({ rows, now, onOpen }: { rows: Row[]; now: number; onOpen: (key: string) => void }) {
  const top = useMemo(() => [...rows].sort((a, b) => b.stars - a.stars).slice(0, 5), [rows])
  const [ref, width] = useWidth<HTMLDivElement>()
  const { parts, series, pending } = useGrowthHistory(top)
  const plotWidth = Math.max(0, width - TM.l - TM.r)
  const [cursor, cursorProps] = useChartCursor(TIME_STEPS_COUNT + 1, x => Math.round(((x - TM.l) / Math.max(1, plotWidth)) * TIME_STEPS_COUNT))
  const model = buildGrowthChartModel(series, now, width, cursor)

  return (
    <div>
      <div
        ref={ref}
        className="tr-scrub relative select-none"
        style={{ height: TIME_H }}
        aria-label="Star history of the five most-starred repositories. Use the arrow keys to move through time."
        aria-valuetext={model.valueText}
        {...cursorProps}
      >
        <GrowthHistorySvg width={width} series={series} yTicks={model.yTicks} xTicks={model.xTicks} step={model.step} sx={model.sx} sy={model.sy} baseY={model.baseY} at={model.at} readings={model.readings} tipX={model.tipX} />
        {series.length === 0 ? <GrowthHistoryEmptyState pending={pending} /> : null}
        <GrowthHistoryTooltip at={model.at} readings={model.readings} spanDays={model.spanDays} tipLeft={model.tipLeft} height={TIME_H} />
      </div>
      <GrowthHistoryLegend top={top} parts={parts} series={series} onOpen={onOpen} />
      <p className="mt-2 text-[12px] leading-relaxed text-[var(--tr-dim)]">
        Each line is one repository’s stars over time, from the dates GitHub keeps for every star.
        {model.anyLimited ? " A dashed end is a straight line to today’s total, because GitHub would not serve the newest stars." : ""} Large repositories are sampled.
      </p>
    </div>
  )
}


// One panel for every chart: the three leader charts need no request; the growth chart reads GitHub, so it waits until it is chosen.
type ChartView = Metric | "time"
function ChartPanel({ rows, hotKey, onHot, onOpen, now }: { rows: Row[]; hotKey: string | null; onHot: (key: string | null) => void; onOpen: (key: string) => void; now: number }) {
  const [view, setView] = useState<ChartView>("stars")
  const m = METRICS.find(x => x.value === view) ?? null
  const options: ReadonlyArray<{ value: ChartView; label: ReactNode; title: string }> = [
    ...METRICS.map(x => ({ value: x.value as ChartView, label: x.label, title: x.title })),
    { value: "time", label: "Over time", title: "Lines: the star history of the five biggest" },
  ]
  return (
    <div className="tr-panel min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h3 className="tr-title">{m ? "Leaders" : "Growth over time"}</h3>
          <p className="mt-0.5 text-[12px] text-[var(--tr-dim)]">{m ? `The biggest repositories by ${m.label.toLowerCase()}` : "How the five biggest got here"}</p>
        </div>
        <Seg label="Chart" value={view} onChange={setView} options={options} />
      </div>
      {m ? <Leaders m={m} rows={rows} hotKey={hotKey} onHot={onHot} onOpen={onOpen} now={now} /> : <GrowthOverTime rows={rows} now={now} onOpen={onOpen} />}
    </div>
  )
}

// How the loaded repositories split by language: one bar, then a list that doubles as a filter. Repositories GitHub gives
// no language (lists, books, notes, data) form their own group, "Docs & data".
function LanguageMix({ rows, language, canPick, onPick }: { rows: Row[]; language: string; canPick: boolean; onPick: (language: string) => void }) {
  const [by, setBy] = useState<"repos" | "stars">("repos")
  const groups = useMemo(() => {
    const map = new Map<string, { repos: number; stars: number }>()
    for (const r of rows) {
      const key = r.language ?? DOCS_LANGUAGE
      const g = map.get(key) ?? { repos: 0, stars: 0 }
      g.repos += 1
      g.stars += r.stars
      map.set(key, g)
    }
    const total = by === "repos" ? rows.length : rows.reduce((s, r) => s + r.stars, 0)
    const list = [...map.entries()].map(([name, g]) => ({ name, value: by === "repos" ? g.repos : g.stars, repos: g.repos, share: total > 0 ? (by === "repos" ? g.repos : g.stars) / total : 0 })).sort((a, b) => b.value - a.value)
    const top = list.slice(0, 7)
    const rest = list.slice(7)
    if (rest.length > 0) top.push({ name: "Other", value: rest.reduce((s, x) => s + x.value, 0), repos: rest.reduce((s, x) => s + x.repos, 0), share: rest.reduce((s, x) => s + x.share, 0) })
    return top
  }, [rows, by])

  return (
    <div className="tr-panel min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="tr-title">Languages</h3>
        <Seg label="Weigh languages by" value={by} onChange={setBy} options={[{ value: "repos", label: "Repositories" }, { value: "stars", label: "Stars" }]} />
      </div>
      <div className="tr-wipe flex h-2.5 gap-[2px]" role="img" aria-label={`Share of ${by === "repos" ? "repositories" : "stars"} by language: ${groups.map(g => `${g.name} ${Math.round(g.share * 100)} percent`).join(", ")}`}>
        {groups.map(g => (
          <span key={g.name} className="h-full min-w-[3px] rounded-[2px]" style={{ flexGrow: Math.max(g.share, 0.01), flexBasis: 0, background: g.name === "Other" ? "var(--tr-other)" : langColor(g.name === DOCS_LANGUAGE ? null : g.name) }} title={`${g.name}: ${Math.round(g.share * 100)}%`} />
        ))}
      </div>
      <ul className="mt-3 space-y-0.5">
        {groups.map((g, i) => {
          const pickable = canPick && g.name !== "Other" && g.name !== DOCS_LANGUAGE
          const body = (
            <>
              <LangLogo name={g.name === "Other" || g.name === DOCS_LANGUAGE ? null : g.name} size={16} className={g.name === "Other" ? "opacity-0" : undefined} />
              <span className="min-w-0 flex-1 truncate text-left">{g.name}</span>
              <span className="tr-num shrink-0 text-[var(--tr-dim)]">{by === "repos" ? plural(g.repos, "repo") : `${compact(g.value)} stars`}</span>
              <span className="tr-num w-9 shrink-0 text-right text-[var(--tr-fg)]">{Math.round(g.share * 100)}%</span>
            </>
          )
          return (
            <li key={g.name} className="tr-rise" style={cssVars({ "--i": i })}>
              {pickable ? (
                <button type="button" onClick={() => onPick(language === g.name ? "" : g.name)} aria-pressed={language === g.name} title={language === g.name ? "Clear the language filter" : `Show only ${g.name}`} className="tr-pick w-full !gap-2.5 !text-[12.5px]">
                  {body}
                </button>
              ) : (
                <div className="flex w-full items-center gap-2.5 px-2 py-1.5 text-[12.5px] text-[var(--tr-mut)]" title={g.name === DOCS_LANGUAGE ? "GitHub finds no programming language in these repositories: lists, books, notes or data" : undefined}>
                  {body}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {groups.some(g => g.name === DOCS_LANGUAGE) ? <p className="mt-3 text-[12px] leading-relaxed text-[var(--tr-dim)]">Docs & data: GitHub finds no code language in these, such as lists, books and notes.</p> : null}
    </div>
  )
}

function Overview({
  rows,
  loading,
  open,
  onToggle,
  now,
  hotKey,
  onHot,
  onOpen,
  language,
  canPick,
  onPickLanguage,
}: {
  rows: Row[]
  loading: boolean
  open: boolean
  onToggle: () => void
  now: number
  hotKey: string | null
  onHot: (key: string | null) => void
  onOpen: (key: string) => void
  language: string
  canPick: boolean
  onPickLanguage: (language: string) => void
}) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-h`} className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={`${id}-h`} className="text-[15px] font-semibold tracking-tight text-[var(--tr-fg)]">
          Overview
        </h2>
        <button type="button" className="tr-btn tr-btn--ghost tr-btn--sm" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle}>
          {open ? "Hide" : "Show"}
          <ChevronDown className={cx("transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
        </button>
      </div>
      <div id={`${id}-body`} hidden={!open}>
        {loading || rows.length === 0 ? (
          <div className="space-y-3" aria-hidden="true">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skel key={i} className="h-[98px] !rounded-[6px]" />
              ))}
            </div>
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Skel className="h-[470px] !rounded-[6px]" />
              <Skel className="h-[470px] !rounded-[6px]" />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <StatTiles rows={rows} now={now} onOpen={onOpen} />
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <ChartPanel rows={rows} hotKey={hotKey} onHot={onHot} onOpen={onOpen} now={now} />
              <LanguageMix rows={rows} language={language} canPick={canPick} onPick={onPickLanguage} />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

// ─── Charts for one repository ──────────────────────────────────────────────
// Star history and weekly commits. They behave like the growth map: hover or touch pins a moment, the arrow keys step
// through it, and the tooltip names what is under the cursor. Lines and bars draw in with clip-path and transform.

const HOUR_MS = 3_600_000
const TIME_STEPS = [HOUR_MS, 3 * HOUR_MS, 6 * HOUR_MS, 12 * HOUR_MS, DAY_MS, 2 * DAY_MS, 7 * DAY_MS, 14 * DAY_MS, 30 * DAY_MS, 91 * DAY_MS, 182 * DAY_MS, 365 * DAY_MS, 730 * DAY_MS, 1826 * DAY_MS]

// Round values from 0 to just above `max`, about `count` of them.
function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1]
  const rough = max / count
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const frac = rough / pow
  const step = (frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10) * pow
  const ticks: number[] = []
  for (let i = 0; i * step < max + step; i++) ticks.push(Number((i * step).toFixed(6)))
  return ticks
}
const formatTick = (v: number) => (v >= 1000 ? compact(v) : Number.isInteger(v) ? String(v) : v.toFixed(1))

// Round times for an axis, in the reader's own time zone: whole hours, whole days, or calendar months.
function timeTicks(t0: number, t1: number, max: number): { ticks: number[]; step: number } {
  const span = Math.max(t1 - t0, 1)
  const step = TIME_STEPS.find(s => span / s <= max) ?? TIME_STEPS[TIME_STEPS.length - 1]
  const ticks: number[] = []
  if (step >= 30 * DAY_MS) {
    const months = Math.max(1, Math.round(step / (30.4 * DAY_MS)))
    const d = new Date(t0)
    d.setDate(1)
    d.setHours(0, 0, 0, 0)
    for (let guard = 0; d.getTime() <= t1 && guard < 400; guard++) {
      if (d.getTime() >= t0 && (d.getFullYear() * 12 + d.getMonth()) % months === 0) ticks.push(d.getTime())
      d.setMonth(d.getMonth() + 1)
    }
  } else if (step >= DAY_MS) {
    const days = Math.round(step / DAY_MS)
    const d = new Date(t0)
    d.setHours(0, 0, 0, 0)
    if (d.getTime() < t0) d.setDate(d.getDate() + 1)
    for (let guard = 0; d.getTime() <= t1 && guard < 400; guard++) {
      ticks.push(d.getTime())
      d.setDate(d.getDate() + days)
    }
  } else {
    const hours = Math.round(step / HOUR_MS)
    const d = new Date(t0)
    d.setMinutes(0, 0, 0)
    d.setHours(Math.ceil(d.getHours() / hours) * hours)
    for (let t = d.getTime(), guard = 0; t <= t1 && guard < 400; t += step, guard++) if (t >= t0) ticks.push(t)
  }
  return { ticks, step }
}

function timeLabel(t: number, step: number): string {
  const d = new Date(t)
  if (step < DAY_MS) return d.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" })
  if (step < 30 * DAY_MS) return d.toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })
  if (step < 365 * DAY_MS) return `${d.toLocaleDateString("en", { month: "short", timeZone: "UTC" })} ’${String(d.getUTCFullYear()).slice(2)}`
  return String(d.getUTCFullYear())
}

// A date for a tooltip. Under three days the hour is shown too, because the points are then hours apart.
const formatMoment = (t: number, spanDays: number) =>
  spanDays < 3 ? new Date(t).toLocaleString("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) : formatDate(t)

// A smooth line through the points that never overshoots between them (monotone cubic), so a flat stretch stays flat.
function monotonePath(pts: ReadonlyArray<readonly [number, number]>): string {
  const n = pts.length
  if (n === 0) return ""
  const r = (v: number) => Math.round(v * 10) / 10
  if (n === 1) return `M${r(pts[0][0])},${r(pts[0][1])}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0])
    m.push(dx[i] === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx[i])
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  t.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0
      t[i + 1] = 0
      continue
    }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const s = a * a + b * b
    if (s > 9) {
      const k = 3 / Math.sqrt(s)
      t[i] = k * a * m[i]
      t[i + 1] = k * b * m[i]
    }
  }
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += `C${r(pts[i][0] + h)},${r(pts[i][1] + t[i] * h)} ${r(pts[i + 1][0] - h)},${r(pts[i + 1][1] - t[i + 1] * h)} ${r(pts[i + 1][0])},${r(pts[i + 1][1])}`
  }
  return d
}

// ─── Star history maths ─────────────────────────────────────────────────────
interface Segment {
  from: StarPoint
  to: StarPoint
  days: number
  gained: number
  // Stars a day over this stretch: gained / days. An average over the stretch, not a measurement of each day in it.
  rate: number
  // The newest stretch when GitHub would not serve the newest pages of the star list: a straight line to today's total.
  estimated: boolean
}

function segmentsOf(points: StarPoint[], limited: boolean): Segment[] {
  const out: Segment[] = []
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]
    const to = points[i]
    const days = Math.max((to.t - from.t) / DAY_MS, 1 / 24)
    const gained = Math.max(0, to.n - from.n)
    out.push({ from, to, days, gained, rate: gained / days, estimated: limited && i === points.length - 1 })
  }
  return out
}

// Stars at a moment, read off the line between the two points around it.
function starsAt(points: StarPoint[], t: number): number {
  if (points.length === 0) return 0
  if (t <= points[0].t) return points[0].n
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i].t) {
      const a = points[i - 1]
      const b = points[i]
      return b.t === a.t ? b.n : a.n + ((b.n - a.n) * (t - a.t)) / (b.t - a.t)
    }
  }
  return points[points.length - 1].n
}

// ─── Shared chart parts ─────────────────────────────────────────────────────
// A cursor over `count` positions: the pointer sets it, the arrow keys move it. Exposed as a slider so a screen reader
// can step through the chart and hear each position, because the picture itself is hidden from them.
function useChartCursor(count: number, indexAt: (x: number) => number) {
  const [cursor, setCursor] = useState<number | null>(null)
  const last = Math.max(0, count - 1)
  const set = (e: ReactPointerEvent<HTMLDivElement>) => setCursor(clamp(indexAt(e.clientX - e.currentTarget.getBoundingClientRect().left), 0, last))
  const props = {
    tabIndex: 0,
    role: "slider" as const,
    "aria-orientation": "horizontal" as const,
    "aria-valuemin": 0,
    "aria-valuemax": last,
    "aria-valuenow": Math.min(cursor ?? last, last),
    onPointerDown: set,
    onPointerMove: set,
    onPointerLeave: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse") setCursor(null)
    },
    onFocus: () => setCursor(c => c ?? last),
    onBlur: () => setCursor(null),
    onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => {
      const at = Math.min(cursor ?? last, last)
      let to: number
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = Math.max(0, at - 1)
      else if (e.key === "ArrowRight" || e.key === "ArrowUp") to = Math.min(last, at + 1)
      else if (e.key === "Home") to = 0
      else if (e.key === "End") to = last
      else return
      e.preventDefault()
      setCursor(to)
    },
  }
  return [cursor === null ? null : Math.min(cursor, last), props] as const
}

interface Tip {
  x: number
  y: number
  title: string
  rows: Array<[string, string]>
  note?: string
}

function ChartTip({ tip, width, height }: { tip: Tip | null; width: number; height: number }) {
  const x = tip ? (tip.x > width - 252 ? tip.x - 240 : tip.x + 14) : 0
  const y = tip ? clamp(tip.y - 24, 4, Math.max(4, height - 138)) : 0
  return (
    <div className="tr-tip" data-off={tip ? undefined : ""} style={{ left: 0, top: 0, transform: `translate(${x}px, ${y}px)` }} aria-hidden="true">
      {tip ? (
        <>
          <div className="text-[12.5px] font-semibold text-[var(--tr-fg)]">{tip.title}</div>
          <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {tip.rows.map(([k, v]) => (
              <Fragment key={k}>
                <dt className="text-[var(--tr-dim)]">{k}</dt>
                <dd className="tr-num text-right text-[var(--tr-fg)]">{v}</dd>
              </Fragment>
            ))}
          </dl>
          {tip.note ? <p className="mt-1.5 border-t border-[var(--tr-line)] pt-1.5 text-[12px] leading-snug text-[var(--tr-dim)]">{tip.note}</p> : null}
        </>
      ) : null}
    </div>
  )
}

function ChartStat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[6px] border border-[var(--tr-line)] bg-[var(--tr-s1)] px-3 py-2.5">
      <div className="tr-label">{label}</div>
      <div className="tr-num mt-1 truncate text-[15px] font-semibold leading-tight text-[var(--tr-fg)]">{value}</div>
      {detail ? <div className="mt-0.5 truncate text-[12px] text-[var(--tr-dim)]">{detail}</div> : null}
    </div>
  )
}

const CHART_H = 248
const CM = { t: 12, r: 14, b: 28, l: 46 }

// ─── Star history ───────────────────────────────────────────────────────────
function StarHistoryStats({ total, created, t0, average, ageDays, gain30, exact, best, rangeText }: {
  total: number
  created: number
  t0: number
  average: number
  ageDays: number
  gain30: number | null
  exact: boolean
  best: Segment | null
  rangeText: (segment: Segment) => string
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <ChartStat label="Stars now" value={grouped(total)} detail={`since ${formatDate(Number.isFinite(created) ? created : t0)}`} />
      <ChartStat label="Average" value={`+${formatPace(average)}/day`} detail={`over ${formatAge(ageDays)}`} />
      <ChartStat label="Last 30 days" value={gain30 === null ? "n/a" : `${exact ? "" : "about "}+${grouped(Math.max(0, gain30))}`} detail={gain30 === null ? "newest stars not dated" : exact ? "counted" : "from samples"} />
      <ChartStat label="Fastest stretch" value={best ? `+${formatPace(best.rate)}/day` : "n/a"} detail={best ? rangeText(best) : "no gains found"} />
    </div>
  )
}

function StarHistoryPlot({
  chartRef, width, seen, mode, setMode, cursor, cursorProps, valueText, yTicks, xTicks, step,
  sx, sy, baseY, modeKey, areaPath, linePath, linePoints, segs, limited, tip,
}: {
  chartRef: RefObject<HTMLDivElement | null>
  width: number
  seen: boolean
  mode: "total" | "rate"
  setMode: (mode: "total" | "rate") => void
  cursor: number | null
  cursorProps: ReturnType<typeof useChartCursor>[1]
  valueText: string
  yTicks: number[]
  xTicks: number[]
  step: number
  sx: (time: number) => number
  sy: (value: number) => number
  baseY: number
  modeKey: string
  areaPath: string
  linePath: string
  linePoints: readonly (readonly [number, number])[]
  segs: Segment[]
  limited: boolean
  tip: Tip | null
}) {
  return (
    <>
      <div className="mb-2 mt-4 flex items-center justify-between gap-3">
        <h3 className="tr-title">Stars over time</h3>
        <Seg label="Star history view" value={mode} onChange={setMode} className="!p-[2px]" options={[{ value: "total", label: "Total" }, { value: "rate", label: "Per day" }]} />
      </div>
      <div
        ref={chartRef}
        className="tr-scrub relative select-none"
        style={{ height: CHART_H }}
        aria-label="Star history. Use the arrow keys to move through it."
        aria-valuetext={valueText}
        {...cursorProps}
      >
        {width > 0 ? (
          <div key={modeKey} className={cx("absolute inset-0", seen && mode === "total" && "tr-wipe")} style={{ visibility: seen ? undefined : "hidden" }}>
            <svg width={width} height={CHART_H} className="tr-chart" aria-hidden="true">
              {yTicks.map(v => (
                <g key={v}>
                  <line className="tr-grid" x1={CM.l} x2={width - CM.r} y1={sy(v)} y2={sy(v)} />
                  <text className="tr-tick" x={CM.l - 8} y={sy(v) + 4} textAnchor="end">{formatTick(v)}</text>
                </g>
              ))}
              {xTicks.map(t => {
                const x = sx(t)
                return <text key={t} className="tr-tick" x={x} y={CHART_H - 8} textAnchor={x < CM.l + 18 ? "start" : x > width - CM.r - 18 ? "end" : "middle"}>{timeLabel(t, step)}</text>
              })}
              <line className="tr-axis" x1={CM.l} x2={width - CM.r} y1={baseY} y2={baseY} />
              {mode === "total" ? (
                <>
                  <path d={areaPath} fill="var(--tr-ac)" fillOpacity=".1" />
                  <path d={linePath} fill="none" stroke="var(--tr-ac)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
                  {limited ? <line x1={linePoints[linePoints.length - 2][0]} y1={linePoints[linePoints.length - 2][1]} x2={linePoints[linePoints.length - 1][0]} y2={linePoints[linePoints.length - 1][1]} stroke="var(--tr-ac)" strokeWidth="2.25" strokeDasharray="4 5" strokeLinecap="round" /> : null}
                </>
              ) : (
                segs.map((segment, i) => {
                  const x0 = sx(segment.from.t)
                  const w = Math.max(1.5, sx(segment.to.t) - x0 - (segs.length > 60 ? 0 : 1.5))
                  const h = Math.max(1, (segment.rate / (yTicks[yTicks.length - 1] || 1)) * (CHART_H - CM.t - CM.b))
                  return (
                    <rect
                      key={i}
                      className={seen ? "tr-grow" : undefined}
                      style={cssVars({ "--i": i })}
                      x={x0}
                      y={baseY - h}
                      width={w}
                      height={h}
                      rx="1.5"
                      fill={segment.estimated ? "none" : "var(--tr-ac)"}
                      fillOpacity={cursor === i ? 1 : 0.78}
                      stroke={segment.estimated ? "var(--tr-ac)" : "none"}
                      strokeDasharray={segment.estimated ? "3 3" : undefined}
                    />
                  )
                })
              )}
            </svg>
          </div>
        ) : null}
        {width > 0 && tip && mode === "total" ? (
          <svg width={width} height={CHART_H} className="pointer-events-none absolute inset-0" aria-hidden="true">
            <line x1={tip.x} x2={tip.x} y1={tip.y} y2={baseY} stroke="rgba(239,239,239,.4)" strokeDasharray="2 3" />
            <circle cx={tip.x} cy={tip.y} r="5" fill="var(--tr-bg)" stroke="var(--tr-ac)" strokeWidth="2.25" />
          </svg>
        ) : null}
        <ChartTip tip={tip} width={width} height={CHART_H} />
      </div>
    </>
  )
}

function StarHistoryMethodNote({ exact, limited }: { exact: boolean; limited: boolean }) {
  const note = exact
    ? "Every star is counted: GitHub dates each one. The chart splits the repository's life into equal slices."
    : limited
      ? "Sampled: GitHub is asked for the date of stars spread across the list. It would not serve the newest pages, so the dashed stretch is a straight line to today's total and its pace is an average."
      : "Sampled: GitHub is asked for the date of stars spread across the list, and the line between those points is straight."
  return <p className="mt-2 text-[12px] leading-relaxed text-[var(--tr-dim)]">{note}</p>
}

interface StarHistoryModel {
  t0: number
  t1: number
  spanDays: number
  total: number
  pw: number
  ph: number
  yTicks: number[]
  yMax: number
  sx: (time: number) => number
  sy: (value: number) => number
  count: number
  created: number
  ageDays: number
  average: number
  gain30: number | null
  best: Segment | null
  rangeText: (segment: Segment) => string
  xTicks: number[]
  step: number
  linePoints: readonly (readonly [number, number])[]
  linePath: string
  baseY: number
  areaPath: string
}

function buildStarHistoryModel(points: StarPoint[], segs: Segment[], limited: boolean, createdAt: string, now: number, mode: "total" | "rate", width: number): StarHistoryModel {
  const t0 = points[0]?.t ?? now
  const t1 = points[points.length - 1]?.t ?? now
  const spanDays = (t1 - t0) / DAY_MS
  const total = points[points.length - 1]?.n ?? 0
  const pw = Math.max(0, width - CM.l - CM.r)
  const ph = CHART_H - CM.t - CM.b
  const yTicks = niceTicks(mode === "total" ? total : Math.max(...segs.map(s => s.rate), 0), mode === "total" ? 5 : 4)
  const yMax = yTicks[yTicks.length - 1] || 1
  const sx = (t: number) => CM.l + (t1 === t0 ? 0 : ((t - t0) / (t1 - t0)) * pw)
  const sy = (v: number) => CM.t + ph - (v / yMax) * ph
  const count = mode === "total" ? points.length : segs.length
  const created = Date.parse(createdAt)
  const ageDays = Number.isFinite(created) ? Math.max(1, (now - created) / DAY_MS) : Math.max(1, spanDays)
  const average = total / ageDays
  const gain30 = limited ? null : total - starsAt(points, now - 30 * DAY_MS)
  const best = segs.reduce<Segment | null>((b, s) => (!s.estimated && s.gained > 0 && (b === null || s.rate > b.rate) ? s : b), null)
  const rangeText = (segment: Segment) => (segment.days < 1.5 ? formatMoment(segment.from.t, spanDays) : `${formatDate(segment.from.t, false)} to ${formatDate(segment.to.t, false)}`)
  const { ticks: xTicks, step } = timeTicks(t0, t1, Math.max(2, Math.floor(pw / 84)))
  const linePoints = points.map(p => [sx(p.t), sy(p.n)] as const)
  const solid = limited ? linePoints.slice(0, -1) : linePoints
  const linePath = monotonePath(solid)
  const baseY = CM.t + ph
  const areaPath = solid.length > 0 ? `${linePath}L${solid[solid.length - 1][0]},${baseY}L${solid[0][0]},${baseY}Z` : ""
  return { t0, t1, spanDays, total, pw, ph, yTicks, yMax, sx, sy, count, created, ageDays, average, gain30, best, rangeText, xTicks, step, linePoints, linePath, baseY, areaPath }
}

function starHistoryIndex(mode: "total" | "rate", points: StarPoint[], segs: Segment[], sx: (time: number) => number, x: number) {
  if (mode === "total") {
    let best = 0
    let bestDistance = Infinity
    points.forEach((point, index) => {
      const distance = Math.abs(sx(point.t) - x)
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    return best
  }
  const index = segs.findIndex(segment => x <= sx(segment.to.t))
  return index === -1 ? segs.length - 1 : index
}

function buildStarHistoryTooltip(points: StarPoint[], segs: Segment[], model: StarHistoryModel, mode: "total" | "rate", cursor: number | null): { tip: Tip | null; valueText: string } {
  if (cursor === null) return { tip: null, valueText: "" }
  if (mode === "total") {
    const point = points[cursor]
    const previous = points[cursor - 1]
    const segment = segs[cursor - 1]
    return {
      tip: {
        x: model.sx(point.t),
        y: model.sy(point.n),
        title: formatMoment(point.t, model.spanDays),
        rows: [
          ["Stars", grouped(point.n)],
          ...(segment ? ([["Gained", `+${grouped(segment.gained)}`], ["Pace", `+${formatPace(segment.rate)}/day`]] as Array<[string, string]>) : []),
        ],
        note: segment ? `Since ${formatMoment(previous.t, model.spanDays)}${segment.estimated ? ". A straight line: GitHub would not date the newest stars." : ""}` : cursor === 0 ? (point.n === 0 ? "The repository was created." : "The first star.") : undefined,
      },
      valueText: `${formatMoment(point.t, model.spanDays)}: ${grouped(point.n)} ${point.n === 1 ? "star" : "stars"}${segment ? `, ${formatPace(segment.rate)} a day since the previous point` : ""}`,
    }
  }

  const segment = segs[cursor]
  const rangeText = model.rangeText(segment)
  return {
    tip: {
      x: (model.sx(segment.from.t) + model.sx(segment.to.t)) / 2,
      y: model.sy(segment.rate),
      title: rangeText,
      rows: [
        ["Per day", `+${formatPace(segment.rate)}`],
        ["Gained", `+${grouped(segment.gained)}`],
        ["Stars after", grouped(segment.to.n)],
      ],
      note: segment.estimated ? "A straight line: GitHub would not date the newest stars, so this is an average." : `An average over ${segment.days < 1 ? "this hour or so" : `${Math.round(segment.days)} day${Math.round(segment.days) === 1 ? "" : "s"}`}.`,
    },
    valueText: `${rangeText}: ${formatPace(segment.rate)} stars a day, ${grouped(segment.gained)} gained`,
  }
}

function StarHistoryChart({ history, createdAt, now }: { history: NonNullable<History["starHistory"]>; createdAt: string; now: number }) {
  const [mode, setMode] = useState<"total" | "rate">("total")
  const [ref, width] = useWidth<HTMLDivElement>()
  const [viewRef, seen] = useInView<HTMLDivElement>()
  const { points, exact, limited } = history
  const segs = useMemo(() => segmentsOf(points, limited), [points, limited])
  const model = buildStarHistoryModel(points, segs, limited, createdAt, now, mode, width)
  const indexAt = (x: number) => starHistoryIndex(mode, points, segs, model.sx, x)
  const [cursor, cursorProps] = useChartCursor(model.count, indexAt)
  const { tip, valueText } = buildStarHistoryTooltip(points, segs, model, mode, cursor)

  if (points.length < 2) {
    return <p className="rounded-[6px] border border-[var(--tr-line)] bg-[var(--tr-s1)] px-4 py-6 text-center text-[13px] text-[var(--tr-mut)]">Too few dated stars to draw a history.</p>
  }

  return (
    <div ref={viewRef}>
      <StarHistoryStats
        total={model.total}
        created={model.created}
        t0={model.t0}
        average={model.average}
        ageDays={model.ageDays}
        gain30={model.gain30}
        exact={exact}
        best={model.best}
        rangeText={model.rangeText}
      />
      <StarHistoryPlot
        chartRef={ref}
        width={width}
        seen={seen}
        mode={mode}
        setMode={setMode}
        cursor={cursor}
        cursorProps={cursorProps}
        valueText={valueText || `${grouped(model.total)} stars now`}
        yTicks={model.yTicks}
        xTicks={model.xTicks}
        step={model.step}
        sx={model.sx}
        sy={model.sy}
        baseY={model.baseY}
        modeKey={mode}
        areaPath={model.areaPath}
        linePath={model.linePath}
        linePoints={model.linePoints}
        segs={segs}
        limited={limited}
        tip={tip}
      />
      <StarHistoryMethodNote exact={exact} limited={limited} />
    </div>
  )
}


// ─── Weekly commits ─────────────────────────────────────────────────────────
function CommitChartPending({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-[6px] border border-[var(--tr-line)] bg-[var(--tr-s1)] px-4 py-6 text-center">
      <p className="text-[13.5px] text-[var(--tr-fg)]">GitHub is still working out this repository’s commit activity.</p>
      <p className="mt-1 text-[12.5px] text-[var(--tr-mut)]">It computes it the first time anyone asks. Try again in a moment.</p>
      <button type="button" className="tr-btn mt-3" onClick={onRetry}>
        <RefreshCw aria-hidden="true" /> Check again
      </button>
    </div>
  )
}

function CommitChartEmpty() {
  return <p className="rounded-[6px] border border-[var(--tr-line)] bg-[var(--tr-s1)] px-4 py-6 text-center text-[13px] text-[var(--tr-mut)]">GitHub has no weekly commit data for this repository. Very large repositories are left out of it.</p>
}

function CommitChartGraph({
  chartRef,
  width,
  viewRef,
  seen,
  weeks,
  n,
  pw,
  ph,
  band,
  yTicks,
  yMax,
  sy,
  baseY,
  ticks,
  step,
  cursor,
  cursorProps,
  sum,
  busiest,
  activeWeeks,
  w,
  tip,
}: {
  chartRef: RefObject<HTMLDivElement | null>
  width: number
  viewRef: (node: HTMLDivElement | null) => void
  seen: boolean
  weeks: { t: number; total: number }[]
  n: number
  pw: number
  ph: number
  band: number
  yTicks: number[]
  yMax: number
  sy: (value: number) => number
  baseY: number
  ticks: number[]
  step: number
  cursor: number | null
  cursorProps: ReturnType<typeof useChartCursor>[1]
  sum: number
  busiest: { t: number; total: number } | null
  activeWeeks: number
  w: { t: number; total: number } | null
  tip: Tip | null
}) {
  return (
    <div ref={viewRef}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <ChartStat label="Commits, 12 months" value={grouped(sum)} detail={`${n} weeks counted`} />
        <ChartStat label="Average a week" value={(sum / n).toFixed(sum / n < 10 ? 1 : 0)} detail="commits" />
        <ChartStat label="Busiest week" value={busiest ? grouped(busiest.total) : "n/a"} detail={busiest ? formatDate(busiest.t, false) : undefined} />
        <ChartStat label="Weeks with commits" value={`${activeWeeks} of ${n}`} detail={activeWeeks === n ? "every week" : `${n - activeWeeks} quiet`} />
      </div>

      <h3 className="tr-title mb-2 mt-5">Commits a week</h3>
      <div
        ref={chartRef}
        className="tr-scrub relative select-none"
        style={{ height: CHART_H - 52 }}
        aria-label="Commits per week over the last year. Use the arrow keys to move through it."
        aria-valuetext={w ? `Week of ${formatDate(w.t)}: ${plural(w.total, "commit")}` : `${plural(sum, "commit")} in ${plural(n, "week")}`}
        {...cursorProps}
      >
        {width > 0 ? (
          <svg width={width} height={CHART_H - 52} className="tr-chart" style={{ visibility: seen ? undefined : "hidden" }} aria-hidden="true">
            {yTicks.map(v => (
              <g key={v}>
                <line className="tr-grid" x1={CM.l} x2={width - CM.r} y1={sy(v)} y2={sy(v)} />
                <text className="tr-tick" x={CM.l - 8} y={sy(v) + 4} textAnchor="end">{formatTick(v)}</text>
              </g>
            ))}
            {ticks.map(t => {
              const x = CM.l + ((t - weeks[0].t) / WEEK_MS) * band + band / 2
              return (
                <text key={t} className="tr-tick" x={x} y={CHART_H - 52 - 8} textAnchor={x < CM.l + 18 ? "start" : x > width - CM.r - 18 ? "end" : "middle"}>
                  {timeLabel(t, step)}
                </text>
              )
            })}
            <line className="tr-axis" x1={CM.l} x2={width - CM.r} y1={baseY} y2={baseY} />
            {weeks.map((wk, i) => {
              const h = wk.total === 0 ? 1.5 : Math.max(2, (wk.total / yMax) * ph)
              return <rect key={wk.t} className={seen ? "tr-grow" : undefined} style={cssVars({ "--i": i })} x={CM.l + band * i + 1} y={baseY - h} width={Math.max(1, band - 2)} height={h} rx="1.5" fill="var(--tr-sky)" fillOpacity={cursor === i ? 1 : wk.total === 0 ? 0.25 : 0.74} />
            })}
          </svg>
        ) : null}
        <ChartTip tip={tip} width={width} height={CHART_H - 52} />
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-[var(--tr-dim)]">One bar per week, from GitHub’s own weekly commit count on the default branch.</p>
    </div>
  )
}

function CommitChart({ data, onRetry }: { data: NonNullable<History["commitActivity"]>; onRetry: () => void }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [viewRef, seen] = useInView<HTMLDivElement>()
  const weeks = data.weeks
  const n = weeks.length
  const pw = Math.max(0, width - CM.l - CM.r)
  const ph = CHART_H - 52 - CM.t - CM.b
  const band = n > 0 ? pw / n : 0
  const max = weeks.reduce((m, w) => Math.max(m, w.total), 0)
  const yTicks = niceTicks(max, 3)
  const yMax = yTicks[yTicks.length - 1] || 1
  const sy = (v: number) => CM.t + ph - (v / yMax) * ph
  const baseY = CM.t + ph
  const [cursor, cursorProps] = useChartCursor(n, x => Math.floor((x - CM.l) / (band || 1)))

  const sum = weeks.reduce((s, w) => s + w.total, 0)
  const busiest = weeks.reduce<{ t: number; total: number } | null>((b, w) => (b === null || w.total > b.total ? w : b), null)
  const activeWeeks = weeks.filter(w => w.total > 0).length
  const { ticks, step } = useMemo(() => (n > 1 ? timeTicks(weeks[0].t, weeks[n - 1].t, Math.max(2, Math.floor(pw / 70))) : { ticks: [], step: DAY_MS }), [weeks, n, pw])

  if (data.pending) return <CommitChartPending onRetry={onRetry} />
  if (n === 0) return <CommitChartEmpty />

  const w = cursor === null ? null : weeks[cursor]
  const tip: Tip | null = w && cursor !== null
    ? { x: CM.l + band * (cursor + 0.5), y: sy(w.total), title: `Week of ${formatDate(w.t)}`, rows: [["Commits", grouped(w.total)]], note: w.total === 0 ? "No commits this week." : undefined }
    : null

  return (
    <CommitChartGraph
      chartRef={ref}
      width={width}
      viewRef={viewRef}
      seen={seen}
      weeks={weeks}
      n={n}
      pw={pw}
      ph={ph}
      band={band}
      yTicks={yTicks}
      yMax={yMax}
      sy={sy}
      baseY={baseY}
      ticks={ticks}
      step={step}
      cursor={cursor}
      cursorProps={cursorProps}
      sum={sum}
      busiest={busiest}
      activeWeeks={activeWeeks}
      w={w}
      tip={tip}
    />
  )
}


// ─── The list: board, cards, and what sits under them ───────────────────────
// Board and cards are built from the same parts (rank, avatar and name, language, stars with a bar, growth, forks,
// issues, last push, three actions), so a repository reads the same either way. Only the arrangement differs.

function Flags({ row }: { row: Row }) {
  const isNew = row.ageDays !== null && row.ageDays < 14
  if (!isNew && !row.archived) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {isNew ? <NewTag /> : null}
      {row.archived ? (
        <span className="tr-chip tr-chip--tone" style={cssVars({ "--c": "var(--tr-amber)" })}>
          Archived
        </span>
      ) : null}
    </span>
  )
}

function Count({ icon: Icon, value, label }: { icon: typeof GitFork; value: number; label: string }) {
  return (
    <span className="tr-num inline-flex items-center gap-1.5 text-[13px] text-[var(--tr-fg)]" title={`${grouped(value)} ${label}`}>
      <Icon className="size-3.5 text-[var(--tr-dim)]" aria-hidden="true" />
      {compact(value)}
      <span className="sr-only"> {label}</span>
    </span>
  )
}

function ActivityInline({ pushedAt, now }: { pushedAt: string | null; now: number }) {
  const a = activityOf(pushedAt, now)
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--tr-mut)]" title={pushedAt ? `Last push ${formatDate(Date.parse(pushedAt))}` : "Last push unknown"}>
      <i aria-hidden="true" className="inline-block size-1.5 rounded-[2px]" style={{ background: TONE_VAR[a.tone] }} />
      Updated {timeAgo(pushedAt, now)}
      <span style={{ color: TONE_VAR[a.tone] }}>{a.label}</span>
    </span>
  )
}

interface RowHandlers {
  isSaved: (row: Row) => boolean
  onSave: (row: Row) => void
  onOpen: (row: Row) => void
  onHot: (key: string | null) => void
}

// Details, GitLense and Save. On a card and on a narrow row they carry a word; in the wide board they shrink to icons.
function RowButtons({ row, saved, onSave, onOpen }: { row: Row; saved: boolean; onSave: () => void; onOpen: () => void }) {
  return (
    <>
      <button type="button" className="tr-btn tr-btn--sm tr-act" onClick={onOpen} aria-label={`Open details for ${row.fullName}`} title="Details">
        <PanelRight aria-hidden="true" />
        <span className="tr-act-label">Details</span>
      </button>
      <a className="tr-btn tr-btn--sm tr-act" href={gitlenseHref(row.url)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${row.fullName} in GitLense, new tab`} title="Open in GitLense">
        <Telescope aria-hidden="true" />
        <span className="tr-act-label">GitLense</span>
      </a>
      <button type="button" className="tr-btn tr-btn--sm tr-act" aria-pressed={saved} onClick={onSave} aria-label={saved ? `Remove ${row.fullName} from saved` : `Save ${row.fullName}`} title={saved ? "Saved" : "Save"}>
        <Bookmark className={saved ? "fill-current" : undefined} aria-hidden="true" />
        <span className="tr-act-label">{saved ? "Saved" : "Save"}</span>
      </button>
    </>
  )
}

// ─── Board ──────────────────────────────────────────────────────────────────
const HEAD: ReadonlyArray<{ cls: string; label: string; sort?: SortKey; title?: string }> = [
  { cls: "tr-c-rank", label: "#" },
  { cls: "tr-c-ident", label: "Repository", sort: "name" },
  { cls: "tr-c-desc", label: "Description" },
  { cls: "tr-c-lang", label: "Language" },
  { cls: "tr-c-stars", label: "Stars", sort: "stars" },
  { cls: "tr-c-pace", label: "Per day", sort: "pace", title: "Stars gained per day since it was created" },
  { cls: "tr-c-forks", label: "Forks", sort: "forks" },
  { cls: "tr-c-issues", label: "Issues", sort: "issues", title: "Open issues and pull requests" },
  { cls: "tr-c-upd", label: "Updated", sort: "pushed" },
  { cls: "tr-c-meta", label: "Summary" },
  { cls: "tr-c-acts", label: "" },
]

function Board({
  rows,
  sort,
  dir,
  onSort,
  hotKey,
  flashKey,
  now,
  busy,
  ...handlers
}: {
  rows: Row[]
  sort: SortKey
  dir: Dir
  onSort: (key: SortKey) => void
  hotKey: string | null
  flashKey: string | null
  now: number
  busy: boolean
} & RowHandlers) {
  const max = rows.reduce((m, r) => Math.max(m, r.stars), 0)
  const { isSaved, onSave, onOpen, onHot } = handlers
  return (
    <table className="tr-board tr-panel" aria-label="Repositories" aria-busy={busy}>
      <thead>
        <tr className="tr-head">
          {HEAD.map(col => (
            <th key={col.cls} scope="col" className={col.cls} aria-sort={col.sort && col.sort === sort ? (dir === "asc" ? "ascending" : "descending") : undefined}>
              {col.sort ? (
                <button type="button" className="tr-sort" data-on={col.sort === sort ? "" : undefined} title={col.title ?? `Sort by ${col.label.toLowerCase()}`} onClick={() => onSort(col.sort as SortKey)}>
                  {col.label}
                  {col.sort === sort && dir === "asc" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
                </button>
              ) : col.label === "" ? (
                <span className="sr-only">Actions</span>
              ) : col.label === "#" ? (
                <span className="text-[12px] font-medium text-[var(--tr-dim)]" aria-label="Rank">
                  #
                </span>
              ) : (
                <span className="text-[12px] font-medium text-[var(--tr-dim)]">{col.label}</span>
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr
            key={row.key}
            id={rowDomId(row.key)}
            className="tr-row tr-rise"
            style={cssVars({ "--i": i % PAGE_SIZE })}
            data-hot={hotKey === row.key ? "" : undefined}
            data-flash={flashKey === row.key ? "" : undefined}
            onPointerEnter={() => onHot(row.key)}
            onPointerLeave={() => onHot(null)}
            onFocus={() => onHot(row.key)}
            onBlur={() => onHot(null)}
            onClick={e => {
              if (!(e.target as HTMLElement).closest("a,button")) onOpen(row)
            }}
          >
            <td className="tr-c-rank tr-num text-[12.5px] text-[var(--tr-dim)]">
              {i + 1}
            </td>
            <td className="tr-c-ident">
              <div className="flex w-full min-w-0 items-center gap-3">
                <Avatar src={row.avatar} name={row.owner} size={32} eager={i < 6} />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-2">
                    {/* Only the name is the button, so its label can say exactly what is shown. */}
                    <button type="button" className="tr-f min-w-0 rounded text-left" onClick={() => onOpen(row)} aria-label={`Open details for ${row.fullName}`}>
                      <RepoName owner={row.owner} name={row.name} className="min-w-0" />
                    </button>
                    <Flags row={row} />
                  </span>
                  <span className="tr-ident-desc tr-clamp2 mt-0.5 text-[12.5px] leading-snug text-[var(--tr-dim)]">{row.description || "No description"}</span>
                </span>
              </div>
            </td>
            <td className="tr-c-desc text-[13px] leading-snug text-[var(--tr-mut)]">
              <span className="tr-clamp2">{row.description || "No description"}</span>
            </td>
            <td className="tr-c-lang">
              <LangTag name={row.language} />
            </td>
            <td className="tr-c-stars">
              <StarsFig stars={row.stars} max={max} index={i} />
            </td>
            <td className="tr-c-pace">
              <PaceFig pace={row.pace} />
              <span className="block text-[12px] text-[var(--tr-dim)]">over {formatAge(row.ageDays)}</span>
            </td>
            <td className="tr-c-forks tr-num text-[13px] text-[var(--tr-fg)]" title={`${grouped(row.forks)} forks`}>
              {compact(row.forks)}
            </td>
            <td className="tr-c-issues tr-num text-[13px] text-[var(--tr-fg)]" title={`${grouped(row.issues)} open issues and pull requests`}>
              {compact(row.issues)}
            </td>
            <td className="tr-c-upd">
              <ActivityTag pushedAt={row.pushedAt} now={now} />
            </td>
            <td className="tr-c-meta">
              <LangTag name={row.language} />
              <Count icon={GitFork} value={row.forks} label="forks" />
              <Count icon={CircleDot} value={row.issues} label="open issues" />
              <span className="tr-num text-[12.5px] text-[var(--tr-mut)]">
                {row.pace === null ? "n/a" : `+${formatPace(row.pace)}/day`} over {formatAge(row.ageDays)}
              </span>
              <ActivityInline pushedAt={row.pushedAt} now={now} />
            </td>
            <td className="tr-c-acts">
              <RowButtons row={row} saved={isSaved(row)} onSave={() => onSave(row)} onOpen={() => onOpen(row)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ─── Cards ──────────────────────────────────────────────────────────────────
function Cards({ rows, hotKey, flashKey, now, busy, ...handlers }: { rows: Row[]; hotKey: string | null; flashKey: string | null; now: number; busy: boolean } & RowHandlers) {
  const max = rows.reduce((m, r) => Math.max(m, r.stars), 0)
  const { isSaved, onSave, onOpen, onHot } = handlers
  return (
    <ul className="tr-cards grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))" }} aria-label="Repositories" aria-busy={busy}>
      {rows.map((row, i) => (
        <li key={row.key} className="flex">
          <article
            id={rowDomId(row.key)}
            className="tr-card tr-rise w-full"
            style={cssVars({ "--i": i % PAGE_SIZE })}
            data-hot={hotKey === row.key ? "" : undefined}
            data-flash={flashKey === row.key ? "" : undefined}
            onPointerEnter={() => onHot(row.key)}
            onPointerLeave={() => onHot(null)}
            onFocus={() => onHot(row.key)}
            onBlur={() => onHot(null)}
          >
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar src={row.avatar} name={row.owner} size={36} eager={i < 6} />
                <span className="min-w-0 flex-1">
                  <button type="button" className="tr-f tr-card-hit block max-w-full rounded text-left" onClick={() => onOpen(row)} aria-label={`Open details for ${row.fullName}`}>
                    <RepoName owner={row.owner} name={row.name} />
                  </button>
                  <span className="mt-1 flex min-w-0 items-center gap-2">
                    <Flags row={row} />
                  </span>
                </span>
              </div>
              <span className="tr-num pt-1 text-[12.5px] text-[var(--tr-dim)]" title={`Number ${i + 1} in this list`}>
                #{i + 1}
              </span>
            </div>
            <p className="tr-clamp3 text-[13px] leading-[1.5] text-[var(--tr-mut)] sm:h-[4.5em]">{row.description || "No description"}</p>
            <LangTag name={row.language} />
            <StarsFig stars={row.stars} max={max} index={i} />
            <dl className="grid grid-cols-3 gap-2 border-t border-[var(--tr-line)] pt-3">
              <div className="min-w-0">
                <dt className="tr-label">Per day</dt>
                <dd className="mt-1">
                  <PaceFig pace={row.pace} />
                  <span className="block truncate text-[12px] text-[var(--tr-dim)]">over {formatAge(row.ageDays)}</span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="tr-label">Forks</dt>
                <dd className="tr-num mt-1 text-[13px] text-[var(--tr-fg)]">{compact(row.forks)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="tr-label">Issues</dt>
                <dd className="tr-num mt-1 text-[13px] text-[var(--tr-fg)]">{compact(row.issues)}</dd>
              </div>
            </dl>
            <ActivityInline pushedAt={row.pushedAt} now={now} />
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              <RowButtons row={row} saved={isSaved(row)} onSave={() => onSave(row)} onOpen={() => onOpen(row)} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  )
}

// ─── Loading and ending ─────────────────────────────────────────────────────
function BoardSkeleton() {
  return (
    <div className="tr-panel overflow-hidden" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-t border-[var(--tr-line)] p-4 first:border-t-0">
          <Skel className="h-4 w-5" />
          <Skel className="size-8 !rounded-[6px]" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skel className="h-3.5 w-2/5" />
            <Skel className="h-3 w-4/5" />
          </div>
          <Skel className="hidden h-4 w-24 sm:block" />
          <Skel className="h-8 w-16" />
        </div>
      ))}
    </div>
  )
}

function CardsSkeleton() {
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))" }} aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="tr-card">
          <div className="flex items-center gap-3">
            <Skel className="size-9 !rounded-[6px]" />
            <Skel className="h-4 w-3/5" />
          </div>
          <Skel className="h-3 w-full" />
          <Skel className="h-3 w-4/5" />
          <Skel className="h-4 w-1/3" />
          <Skel className="h-8 w-full" />
        </div>
      ))}
    </div>
  )
}

// The button that fetches the next page. When the list ends, one line says why. How many are shown is left to screen readers.
function LoadMore({ shown, hasMore, loading, error, page, onMore }: { shown: number; hasMore: boolean; loading: boolean; error: FailureInfo | null; page: number; onMore: () => void }) {
  if (error) return <div className="mt-4"><ErrorBox error={error} onRetry={onMore} title="Couldn’t load more" compactMode /></div>
  return (
    <div className="mt-6 flex flex-col items-center gap-3 text-center">
      {hasMore ? (
        <button type="button" className="tr-btn tr-btn--more" onClick={onMore} disabled={loading} aria-busy={loading}>
          {loading ? <Spinner size={16} /> : <ChevronDown aria-hidden="true" />}
          {loading ? "Loading" : "Load more"}
        </button>
      ) : (
        <p className="max-w-md text-[12.5px] leading-relaxed text-[var(--tr-dim)]">
          {page >= MAX_PAGE ? "End of the list. GitHub only returns the first 1,000 results of a search." : "That is everything GitHub returned for this list."}
        </p>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {plural(shown, "repository", "repositories")} shown
      </span>
    </div>
  )
}

function EmptyFilters({ onReset }: { onReset: () => void }) {
  return (
    <Empty
      icon={<SlidersHorizontal className="size-4" aria-hidden="true" />}
      title="No repositories match these filters"
      action={
        <button type="button" className="tr-btn mt-1" onClick={onReset}>
          <RotateCcw aria-hidden="true" /> Reset filters
        </button>
      }
    >
      Try a lower minimum star count, a longer time window or another language.
    </Empty>
  )
}

function EmptySearch({ query, onBack }: { query: string; onBack: () => void }) {
  return (
    <Empty
      icon={<Search className="size-4" aria-hidden="true" />}
      title={`No repositories match “${query}”`}
      action={
        <button type="button" className="tr-btn mt-1" onClick={onBack}>
          Back to trending
        </button>
      }
    >
      Check the spelling or try fewer words.
    </Empty>
  )
}

// ─── Repository details ─────────────────────────────────────────────────────
// A panel that slides in over the list: one page you scroll, with a bar at the top that jumps between its sections.
// The header and the first numbers come from the row you opened and fill in as GitHub answers; a link to
// ?repo=owner/name opens the same panel with nothing loaded yet. Three calls feed it (see useRepoPart) and each fills
// only its own sections, so a slow one never holds the rest back. The README sections are text read out of the README
// by rules (readme-insight.ts) and the tools are read out of the repository's files (stack-insight.ts), each saying
// where it came from. Nothing is written for the reader and no model is involved.

interface PartState<T> {
  data: T | null
  error: FeedError | null
  loading: boolean
  reload: () => void
}

// The sections of the page, in order. The bar at the top jumps to them and marks the one in view.
const SECTIONS = [
  { key: "overview", label: "Overview" },
  { key: "stars", label: "Stars" },
  { key: "about", label: "About" },
  { key: "activity", label: "Activity" },
  { key: "stack", label: "Stack" },
  { key: "community", label: "Community" },
  { key: "issues", label: "Issues" },
  { key: "start", label: "Start" },
] as const
type SectionKey = (typeof SECTIONS)[number]["key"]
const SECTION_KEYS: readonly SectionKey[] = SECTIONS.map(s => s.key)

// A GitHub label colour is six hex digits; dark ones are lifted so the swatch shows on a dark page.
function labelColor(color: string): string {
  const hex = color.replace(/^#/, "")
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "#8a8a8a"
  const n = Number.parseInt(hex, 16)
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const lum = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  const [r, g, b] = lum < 120 ? channels.map(c => Math.round(c + (255 - c) * 0.55)) : channels
  return `rgb(${r}, ${g}, ${b})`
}

const formatShare = (share: number) => (share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`)

// A span of days in words: "under a day", "9 days", "5 months", "2.3 years".
function formatSpan(days: number): string {
  if (days < 1) return "under a day"
  if (days < 1.5) return "1 day"
  if (days < 60) return `${Math.round(days)} days`
  if (days < 730) return `${Math.round(days / 30.4)} months`
  return `${(days / 365).toFixed(1)} years`
}

// A timestamp from GitHub, or null when it is missing or unreadable.
function validTime(iso: string | null | undefined): number | null {
  const t = iso ? Date.parse(iso) : Number.NaN
  return Number.isFinite(t) ? t : null
}

// A GithubRepo for a repository opened by link, so it can be saved like any other.
function repoFromInsight(repo: Insight["repo"]): GithubRepo {
  return {
    fullName: repo.fullName,
    name: repo.fullName.split("/")[1] ?? repo.fullName,
    owner: { login: repo.owner.login, avatarUrl: repo.owner.avatarUrl },
    stars: repo.stars,
    forks: repo.forks,
    openIssues: repo.openIssues,
    createdAt: repo.createdAt,
    pushedAt: repo.pushedAt,
    language: repo.language ?? undefined,
    topics: repo.topics,
    description: repo.description,
    htmlUrl: `https://github.com/${repo.fullName}`,
  }
}

// True once the element has been on screen. A chart or a bar holds its entrance until then, so one that starts below
// the fold still draws when you scroll to it, instead of finishing before anyone sees it.
function useInView<T extends HTMLElement>() {
  // A callback ref, so an element that appears later (once its data arrives) is watched from the moment it mounts.
  const [el, setEl] = useState<T | null>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!el || seen) return
    if (typeof IntersectionObserver === "undefined") {
      const id = window.setTimeout(() => setSeen(true), 0)
      return () => window.clearTimeout(id)
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [el, seen])
  return [setEl, seen] as const
}

// The value, once it has stopped changing for `ms`.
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return settled
}

// ─── Small parts ────────────────────────────────────────────────────────────
// The route's own words for a rate limit (it says how long to wait); anything else gets the section's plain line.
const failText = (error: FeedError, plain: string) => (error.status === 429 ? error.message : plain)

function Notice({ children, onRetry, tone = "mut" }: { children: ReactNode; onRetry?: () => void; tone?: "mut" | "rose" }) {
  return (
    <div
      role={tone === "rose" ? "alert" : undefined}
      className={cx(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[6px] border px-4 py-3 text-[13px] leading-relaxed",
        tone === "rose" ? "border-[var(--tr-rose-line)] bg-[var(--tr-rose-wash)] text-[var(--tr-fg)]" : "border-[var(--tr-line)] bg-[var(--tr-s1)] text-[var(--tr-mut)]"
      )}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {onRetry ? (
        <button type="button" className="tr-btn tr-btn--sm" onClick={onRetry}>
          <RefreshCw aria-hidden="true" /> Try again
        </button>
      ) : null}
    </div>
  )
}

function Block({ title, from, hint, children }: { title: string; from?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="tr-title">{title}</h3>
        {from ? (
          <span className="min-w-0 truncate text-[12px] text-[var(--tr-dim)]" title={`Read from the README section “${from}”`}>
            From “{from}”
          </span>
        ) : hint ? (
          <span className="min-w-0 truncate text-[12px] text-[var(--tr-dim)]">{hint}</span>
        ) : null}
      </div>
      {children}
    </div>
  )
}

function DSection({ id, title, note, children }: { id: SectionKey; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section data-sec={id} aria-label={title} className="tr-sec min-w-0">
      <header className="mb-4 flex items-end justify-between gap-4 border-b border-[var(--tr-line)] pb-2.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--tr-fg)]">{title}</h2>
        {note ? <p className="min-w-0 text-right text-[12px] leading-snug text-[var(--tr-dim)]">{note}</p> : null}
      </header>
      {children}
    </section>
  )
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((text, i) => (
        <li key={text} className="flex gap-3 text-[14px] leading-[1.55] text-[var(--tr-body)]">
          <i aria-hidden="true" className="mt-[9px] size-1.5 shrink-0 rounded-[2px] bg-[var(--tr-ac)]" />
          <span className="min-w-0 break-words">{text}</span>
        </li>
      ))}
    </ul>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-t border-[var(--tr-line)] py-2.5">
      <dt className="tr-label">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-[13.5px] text-[var(--tr-fg)]">{children}</dd>
    </div>
  )
}

// The GitHub mark (from the supplied github.svg). Takes its colour from the surrounding text; the button sizes it.
function GithubMark() {
  return (
    <svg viewBox="0 -0.5 25 25" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="m12.301 0h.093c2.242 0 4.34.613 6.137 1.68l-.055-.031c1.871 1.094 3.386 2.609 4.449 4.422l.031.058c1.04 1.769 1.654 3.896 1.654 6.166 0 5.406-3.483 10-8.327 11.658l-.087.026c-.063.02-.135.031-.209.031-.162 0-.312-.054-.433-.144l.002.001c-.128-.115-.208-.281-.208-.466 0-.005 0-.01 0-.014v.001q0-.048.008-1.226t.008-2.154c.007-.075.011-.161.011-.249 0-.792-.323-1.508-.844-2.025.618-.061 1.176-.163 1.718-.305l-.076.017c.573-.16 1.073-.373 1.537-.642l-.031.017c.508-.28.938-.636 1.292-1.058l.006-.007c.372-.476.663-1.036.84-1.645l.009-.035c.209-.683.329-1.468.329-2.281 0-.045 0-.091-.001-.136v.007c0-.022.001-.047.001-.072 0-1.248-.482-2.383-1.269-3.23l.003.003c.168-.44.265-.948.265-1.479 0-.649-.145-1.263-.404-1.814l.011.026c-.115-.022-.246-.035-.381-.035-.334 0-.649.078-.929.216l.012-.005c-.568.21-1.054.448-1.512.726l.038-.022-.609.384c-.922-.264-1.981-.416-3.075-.416s-2.153.152-3.157.436l.081-.02q-.256-.176-.681-.433c-.373-.214-.814-.421-1.272-.595l-.066-.022c-.293-.154-.64-.244-1.009-.244-.124 0-.246.01-.364.03l.013-.002c-.248.524-.393 1.139-.393 1.788 0 .531.097 1.04.275 1.509l-.01-.029c-.785.844-1.266 1.979-1.266 3.227 0 .025 0 .051.001.076v-.004c-.001.039-.001.084-.001.13 0 .809.12 1.591.344 2.327l-.015-.057c.189.643.476 1.202.85 1.693l-.009-.013c.354.435.782.793 1.267 1.062l.022.011c.432.252.933.465 1.46.614l.046.011c.466.125 1.024.227 1.595.284l.046.004c-.431.428-.718 1-.784 1.638l-.001.012c-.207.101-.448.183-.699.236l-.021.004c-.256.051-.549.08-.85.08-.022 0-.044 0-.066 0h.003c-.394-.008-.756-.136-1.055-.348l.006.004c-.371-.259-.671-.595-.881-.986l-.007-.015c-.198-.336-.459-.614-.768-.827l-.009-.006c-.225-.169-.49-.301-.776-.38l-.016-.004-.32-.048c-.023-.002-.05-.003-.077-.003-.14 0-.273.028-.394.077l.007-.003q-.128.072-.08.184c.039.086.087.16.145.225l-.001-.001c.061.072.13.135.205.19l.003.002.112.08c.283.148.516.354.693.603l.004.006c.191.237.359.505.494.792l.01.024.16.368c.135.402.38.738.7.981l.005.004c.3.234.662.402 1.057.478l.016.002c.33.064.714.104 1.106.112h.007c.045.002.097.002.15.002.261 0 .517-.021.767-.062l-.027.004.368-.064q0 .609.008 1.418t.008.873v.014c0 .185-.08.351-.208.466h-.001c-.119.089-.268.143-.431.143-.075 0-.147-.011-.214-.032l.005.001c-4.929-1.689-8.409-6.283-8.409-11.69 0-2.268.612-4.393 1.681-6.219l-.032.058c1.094-1.871 2.609-3.386 4.422-4.449l.058-.031c1.739-1.034 3.835-1.645 6.073-1.645h.098-.005zm-7.64 17.666q.048-.112-.112-.192-.16-.048-.208.032-.048.112.112.192.144.096.208-.032zm.497.545q.112-.08-.032-.256-.16-.144-.256-.048-.112.08.032.256.159.157.256.047zm.48.72q.144-.112 0-.304-.128-.208-.272-.096-.144.08 0 .288t.272.112zm.672.673q.128-.128-.064-.304-.192-.192-.32-.048-.144.128.064.304.192.192.32.044zm.913.4q.048-.176-.208-.256-.24-.064-.304.112t.208.24q.24.097.304-.096zm1.009.08q0-.208-.272-.176-.256 0-.256.176 0 .208.272.176.256.001.256-.175zm.929-.16q-.032-.176-.288-.144-.256.048-.224.24t.288.128.225-.224z" />
    </svg>
  )
}

function ExternalA({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className ?? "tr-link"}>
      {children}
    </a>
  )
}

function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="tr-panel divide-y divide-[var(--tr-line)]" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-3">
          <Skel className="size-6 !rounded-[6px]" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skel className="h-3.5 w-4/5" />
            <Skel className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ChartSkeleton({ note }: { note: string }) {
  return (
    <div className="tr-panel p-4 sm:p-5" aria-hidden="true">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skel key={i} className="h-[66px] !rounded-[6px]" />
        ))}
      </div>
      <Skel className="mt-5 h-[248px] !rounded-[6px]" />
      <p className="mt-3 text-[12.5px] text-[var(--tr-dim)]">{note}</p>
    </div>
  )
}

// ─── Overview ───────────────────────────────────────────────────────────────
// Eight numbers. The first four are known as soon as the row is; the rest arrive with the `extra` call.
type KeyNumberStat = {
  label: string
  value?: number
  format?: (n: number) => string
  text?: string
  detail: ReactNode
}

/** Keeps the repository-to-tile formatting out of the rendering component. */
function buildKeyNumberStats({ insight, extra, row, now }: { insight: Insight | null; extra: Extra | null; row: Row | null; now: number }): KeyNumberStat[] {
  const repo = insight?.repo ?? null
  const stars = repo?.stars ?? row?.stars ?? null
  const forks = repo?.forks ?? row?.forks ?? null
  const openAll = repo?.openIssues ?? row?.issues ?? null
  const createdT = validTime(repo?.createdAt ?? row?.createdAt)
  const ageDays = createdT === null ? null : Math.max(1, (now - createdT) / DAY_MS)
  // GitHub's open-issue count includes pull requests. Once the pull-request count is known they are told apart.
  const pulls = extra?.pulls.open ?? null
  const issues = openAll === null ? null : pulls === null ? openAll : Math.max(0, openAll - pulls)
  const people = extra?.contributorsCount ?? null
  const topPeople = insight?.contributors.length ?? 0
  const newest = extra?.releases[0] ?? insight?.release ?? null
  const known = extra !== null || insight !== null

  return [
    { label: "Stars", value: stars ?? 0, format: grouped, text: stars === null ? "…" : undefined, detail: ageDays === null || stars === null ? "" : `+${formatPace(stars / ageDays)}/day on average` },
    { label: "Forks", value: forks ?? 0, format: grouped, text: forks === null ? "…" : undefined, detail: "copies made" },
    { label: "Watchers", value: repo?.watchers ?? 0, format: grouped, text: repo ? undefined : "…", detail: "following updates" },
    {
      label: "Contributors",
      value: people ?? 0,
      format: grouped,
      text: people === null ? (extra ? (topPeople > 0 ? `${topPeople}+` : "n/a") : "…") : undefined,
      detail: people === null ? (extra ? "top ones listed" : "") : "all time",
    },
    { label: "Open issues", value: issues ?? 0, format: grouped, text: issues === null ? "…" : undefined, detail: pulls === null ? "includes pull requests" : "without pull requests" },
    { label: "Open pull requests", value: pulls ?? 0, format: grouped, text: pulls === null ? (extra ? "n/a" : "…") : undefined, detail: pulls === null ? (extra ? "GitHub wouldn’t say" : "") : "waiting for review" },
    {
      label: "Newest release",
      text: newest ? newest.tag : known ? "None" : "…",
      detail: newest ? `${timeAgo(newest.publishedAt, now)}${newest.prerelease ? ", pre-release" : ""}` : known ? "none published" : "",
    },
    { label: "Age", text: ageDays === null ? "…" : formatAge(ageDays), detail: createdT === null ? "" : `created ${formatDate(createdT)}` },
  ]
}

function KeyNumbers({ insight, extra, row, now }: { insight: Insight | null; extra: Extra | null; row: Row | null; now: number }) {
  const stats = buildKeyNumberStats({ insight, extra, row, now })
  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {stats.map((stat) => <StatTile key={stat.label} {...stat} />)}
    </div>
  )
}

function OverviewDescription({ insight, summary }: { insight: Insight | null; summary: string }) {
  return (
    <Block title="What it is" from={insight?.readme?.summary ? "README intro" : undefined}>
      {!insight && !summary ? (
        <div className="space-y-2" aria-hidden="true">
          <Skel className="h-3.5 w-full" />
          <Skel className="h-3.5 w-11/12" />
          <Skel className="h-3.5 w-3/5" />
        </div>
      ) : summary ? (
        <p className="tr-prose break-words">{summary}</p>
      ) : (
        <p className="text-[13.5px] text-[var(--tr-mut)]">This repository has no description and no README that could be read.</p>
      )}
      {insight?.partial.includes("readme") ? <p className="mt-2 text-[12.5px] text-[var(--tr-rose)]">The README couldn’t be read just now, so only the description is shown.</p> : null}
    </Block>
  )
}

function OverviewTopics({ topics }: { topics: string[] }) {
  if (topics.length === 0) return null
  return (
    <Block title="Topics">
      <ul className="flex flex-wrap gap-2">
        {topics.map(topic => (
          <li key={topic}>
            <ExternalA href={`https://github.com/topics/${encodeURIComponent(topic)}`} className="tr-chip transition-colors hover:border-[var(--tr-line3)] hover:text-[var(--tr-fg)]">
              {topic}
            </ExternalA>
          </li>
        ))}
      </ul>
    </Block>
  )
}

function OverviewFactsLoaded({ repo, url, createdT, pushedT, activity, now }: {
  repo: Insight["repo"]
  url: string
  createdT: number | null
  pushedT: number | null
  activity: ReturnType<typeof activityOf> | null
  now: number
}) {
  return (
    <dl className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      <Fact label="Created">
        {createdT === null ? "Unknown" : <>{formatDate(createdT)} <span className="text-[var(--tr-dim)]">({formatAge((now - createdT) / DAY_MS)} ago)</span></>}
      </Fact>
      <Fact label="Last push">
        {pushedT === null || !activity ? "Unknown" : (
          <>
            {formatDate(pushedT)}{" "}
            <span style={{ color: TONE_VAR[activity.tone] }}>{timeAgo(repo.pushedAt, now)}, {activity.label.toLowerCase()}</span>
          </>
        )}
      </Fact>
      <Fact label="Default branch"><span className="tr-mono text-[12.5px]">{repo.defaultBranch || "unknown"}</span></Fact>
      <Fact label="Size on disk">{formatBytes(repo.sizeKb)}</Fact>
      <Fact label="License">{repo.license ?? "None declared"}</Fact>
      <Fact label="Homepage">{repo.homepage ? <ExternalA href={repo.homepage}>{repo.homepage.replace(/^https?:\/\//, "").replace(/\/$/, "")}</ExternalA> : "None"}</Fact>
      <Fact label="Discussions">{repo.hasDiscussions ? <ExternalA href={`${url}/discussions`}>Open on GitHub</ExternalA> : "Not enabled"}</Fact>
      <Fact label="Status">{[repo.archived ? "Archived, read-only" : "Open for changes", repo.isFork ? "a fork" : "original work"].join(", ")}</Fact>
    </dl>
  )
}

function OverviewFactsState({ repo, url, createdT, pushedT, activity, now }: {
  repo: Insight["repo"] | null
  url: string
  createdT: number | null
  pushedT: number | null
  activity: ReturnType<typeof activityOf> | null
  now: number
}) {
  if (!repo) {
    return (
      <div className="space-y-3" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, i) => <Skel key={i} className="h-9 w-full" />)}
      </div>
    )
  }
  return <OverviewFactsLoaded repo={repo} url={url} createdT={createdT} pushedT={pushedT} activity={activity} now={now} />
}


function OverviewSection({ core, extra, row, fallbackDescription, now }: { core: PartState<Insight>; extra: PartState<Extra>; row: Row | null; fallbackDescription: string; now: number }) {
  const insight = core.data
  const repo = insight?.repo ?? null
  const url = repo ? `https://github.com/${repo.fullName}` : ""
  const summary = insight?.readme?.summary || repo?.description || fallbackDescription
  const activity = repo ? activityOf(repo.pushedAt, now) : null
  const createdT = validTime(repo?.createdAt)
  const pushedT = validTime(repo?.pushedAt)

  return (
    <DSection id="overview" title="Overview">
      <KeyNumbers insight={insight} extra={extra.data} row={row} now={now} />
      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-7">
          <OverviewDescription insight={insight} summary={summary} />
          <OverviewTopics topics={repo?.topics ?? []} />
        </div>
        <OverviewFactsState repo={repo} url={url} createdT={createdT} pushedT={pushedT} activity={activity} now={now} />
      </div>
    </DSection>
  )
}


// ─── Stars ──────────────────────────────────────────────────────────────────
function StarsSection({ part, createdAt, now }: { part: PartState<History>; createdAt: string; now: number }) {
  return (
    <DSection id="stars" title="Stars" note="Every date is GitHub’s; the line is drawn here">
      {part.error ? (
        <Notice tone="rose" onRetry={part.reload}>
          {part.error.message}
        </Notice>
      ) : !part.data ? (
        <ChartSkeleton note="Reading GitHub’s star list. A large repository can take a few seconds." />
      ) : part.data.starHistory ? (
        <div className="tr-panel p-4 sm:p-5">
          <StarHistoryChart history={part.data.starHistory} createdAt={createdAt} now={now} />
        </div>
      ) : (
        <Notice onRetry={part.data.partial.includes("stars") ? part.reload : undefined}>
          {part.data.partial.includes("stars") ? "GitHub wouldn’t return this repository’s stars just now." : "This repository has no stars yet."}
        </Notice>
      )}
    </DSection>
  )
}

// ─── Activity ───────────────────────────────────────────────────────────────
function CommitList({ part, now }: { part: PartState<Extra>; now: number }) {
  const data = part.data
  return (
    <Block title="Latest commits" hint="Default branch">
      {part.error ? (
        <Notice tone="rose" onRetry={part.reload}>
          {failText(part.error, "Couldn’t load the commits.")}
        </Notice>
      ) : !data ? (
        <ListSkeleton rows={4} />
      ) : data.partial.includes("commits") ? (
        <Notice onRetry={part.reload}>GitHub wouldn’t return the commits just now.</Notice>
      ) : data.commits.length === 0 ? (
        <Notice>No commits were found on the default branch.</Notice>
      ) : (
        <ul className="tr-panel overflow-hidden">
          {data.commits.map(c => (
            <li key={c.sha} className="flex items-start gap-3 border-t border-[var(--tr-line)] px-3.5 py-3 first:border-t-0">
              <Avatar src={c.avatarUrl} name={c.login || c.author || "?"} size={24} />
              <div className="min-w-0 flex-1">
                <ExternalA href={c.url} className="tr-link tr-clamp2 break-words text-[13.5px] font-medium leading-snug">
                  {c.message || "(no message)"}
                </ExternalA>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[var(--tr-dim)]">
                  <span className="min-w-0 truncate">{c.author || c.login || "Unknown"}</span>
                  <span>{timeAgo(c.date, now)}</span>
                  <span className="tr-mono">{c.sha}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Block>
  )
}

function ReleaseList({ part, now }: { part: PartState<Extra>; now: number }) {
  const data = part.data
  const times = data ? data.releases.map(r => validTime(r.publishedAt)).filter((t): t is number => t !== null) : []
  // Days between neighbouring releases, newest first, so the pace comes from the same few releases that are listed.
  const gaps = times.slice(0, -1).map((t, i) => (t - times[i + 1]) / DAY_MS).filter(d => d >= 0)
  const gap = gaps.length >= 2 ? median(gaps) : null
  return (
    <Block title="Releases" hint={gap === null ? undefined : `About every ${formatSpan(gap)}`}>
      {part.error ? (
        <Notice tone="rose" onRetry={part.reload}>
          {failText(part.error, "Couldn’t load the releases.")}
        </Notice>
      ) : !data ? (
        <ListSkeleton rows={3} />
      ) : data.partial.includes("releases") ? (
        <Notice onRetry={part.reload}>GitHub wouldn’t return the releases just now.</Notice>
      ) : data.releases.length === 0 ? (
        <Notice>No releases are published. Some projects tag versions without publishing them, so check the tags on GitHub.</Notice>
      ) : (
        <ol className="tr-panel relative space-y-0 px-4 py-3.5">
          {data.releases.map((r, i) => {
            const t = validTime(r.publishedAt)
            return (
              <li key={r.tag} className="relative flex gap-3.5 pb-4 last:pb-0">
                <span aria-hidden="true" className="relative mt-[7px] flex shrink-0 flex-col items-center">
                  <i className={cx("size-2 rounded-[2px]", r.prerelease ? "bg-[var(--tr-amber)]" : "bg-[var(--tr-ok)]")} />
                  {i < data.releases.length - 1 ? <i className="absolute top-3.5 h-[calc(100%+14px)] w-px bg-[var(--tr-line2)]" /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <ExternalA href={r.url} className="tr-link break-words text-[13.5px] font-medium">
                      {r.name && r.name !== r.tag ? r.name : r.tag}
                    </ExternalA>
                    {r.name && r.name !== r.tag ? <span className="tr-mono text-[12px] text-[var(--tr-dim)]">{r.tag}</span> : null}
                    {r.prerelease ? (
                      <span className="tr-chip tr-chip--tone !h-[20px] !text-[12px]" style={cssVars({ "--c": "var(--tr-amber)" })}>
                        Pre-release
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[var(--tr-dim)]">{t === null ? "Date unknown" : `${formatDate(t)}, ${timeAgo(r.publishedAt, now)}`}</div>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Block>
  )
}

function ActivitySection({ history, extra, now }: { history: PartState<History>; extra: PartState<Extra>; now: number }) {
  const commits = history.data?.commitActivity ?? null
  return (
    <DSection id="activity" title="Activity" note="Commits, releases and what shipped lately">
      <div className="space-y-8">
        {history.error ? (
          <Notice tone="rose" onRetry={history.reload}>
            {history.error.message}
          </Notice>
        ) : !history.data ? (
          <ChartSkeleton note="Reading the commit activity from GitHub." />
        ) : commits ? (
          <div className="tr-panel p-4 sm:p-5">
            <CommitChart data={commits} onRetry={history.reload} />
          </div>
        ) : (
          <Notice onRetry={history.reload}>GitHub wouldn’t return commit activity just now.</Notice>
        )}
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
          <CommitList part={extra} now={now} />
          <ReleaseList part={extra} now={now} />
        </div>
      </div>
    </DSection>
  )
}

// ─── Stack ──────────────────────────────────────────────────────────────────
const STACK_KINDS: ReadonlyArray<{ kind: string; label: string }> = [
  { kind: "framework", label: "Frameworks" },
  { kind: "library", label: "Libraries" },
  { kind: "data", label: "Data" },
  { kind: "testing", label: "Testing" },
  { kind: "tooling", label: "Tooling" },
  { kind: "infra", label: "Infrastructure" },
]

function LanguageBreakdown({ languages, failed }: { languages: Insight["languages"]; failed: boolean }) {
  const [ref, seen] = useInView<HTMLDivElement>()
  const total = languages.reduce((s, l) => s + l.bytes, 0)
  if (total === 0) {
    return failed ? (
      <Notice>GitHub wouldn’t return the language breakdown just now.</Notice>
    ) : (
      <div className="tr-panel flex items-start gap-3 px-4 py-3.5">
        <LangLogo name={null} size={20} className="mt-0.5" />
        <div className="min-w-0">
          <div className="text-[13.5px] font-medium text-[var(--tr-fg)]">No programming language detected</div>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--tr-mut)]">GitHub finds no code in this repository. It holds documents, lists or data, so it is filed under “{DOCS_LANGUAGE}”.</p>
        </div>
      </div>
    )
  }
  const list = languages.map(l => ({ ...l, share: l.bytes / total }))
  return (
    <div ref={ref}>
      <div
        className={cx("flex h-3 gap-[2px]", seen && "tr-wipe")}
        style={{ visibility: seen ? undefined : "hidden" }}
        role="img"
        aria-label={`Languages by size: ${list.map(l => `${l.name} ${formatShare(l.share)}`).join(", ")}`}
      >
        {list.map(l => (
          <span key={l.name} className="h-full min-w-[3px] rounded-[2px]" style={{ flexGrow: Math.max(l.share, 0.01), flexBasis: 0, background: langColor(l.name) }} title={`${l.name}: ${formatShare(l.share)}`} />
        ))}
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
        {list.map(l => (
          <li key={l.name} className="flex items-center gap-2.5 py-1.5 text-[13px] text-[var(--tr-mut)]">
            <LangLogo name={l.name} size={16} />
            <span className="min-w-0 flex-1 truncate">{l.name}</span>
            <span className="tr-num text-[var(--tr-fg)]">{formatShare(l.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ToolChips({ items }: { items: ReadonlyArray<{ name: string; title?: string }> }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map(item => (
        <li key={item.name} className="tr-chip !h-7 !gap-2 !px-2.5 !text-[12.5px] !text-[var(--tr-fg)]" title={item.title}>
          <LangLogo name={item.name} size={14} />
          {item.name}
        </li>
      ))}
    </ul>
  )
}

function StackLanguagesPanel({ insight }: { insight: Insight | null }) {
  return (
    <Block title="Languages" hint="By amount of code">
      {insight ? (
        <LanguageBreakdown languages={insight.languages} failed={insight.partial.includes("languages")} />
      ) : (
        <div className="space-y-3" aria-hidden="true">
          <Skel className="h-3 w-full" />
          <Skel className="h-24 w-full" />
        </div>
      )}
    </Block>
  )
}

function StackToolsLoading() {
  return (
    <div className="flex flex-wrap gap-2" aria-hidden="true">
      {[84, 112, 70, 96, 64, 104].map((width, index) => <Skel key={index} className="h-7 !rounded-[6px]" style={{ width }} />)}
    </div>
  )
}

function StackToolsFound({ groups, workflows }: {
  groups: { kind: string; label: string; items: StackItem[] }[]
  workflows: number
}) {
  return (
    <div className="space-y-4">
      {groups.map(group => (
        <div key={group.kind}>
          <div className="mb-1.5 text-[12px] text-[var(--tr-dim)]">{group.label}</div>
          <ToolChips items={group.items.map(item => ({ name: item.name, title: `Found in ${item.from}` }))} />
        </div>
      ))}
      {workflows > 0 ? (
        <div>
          <div className="mb-1.5 text-[12px] text-[var(--tr-dim)]">Automation</div>
          <ToolChips items={[{ name: "GitHub Actions", title: `${plural(workflows, "workflow file")} in .github/workflows` }]} />
          <p className="mt-1.5 text-[12px] text-[var(--tr-dim)]">{plural(workflows, "workflow file")} in .github/workflows</p>
        </div>
      ) : null}
    </div>
  )
}

function StackToolsContent({ extra, groups, workflows }: {
  extra: PartState<Extra>
  groups: { kind: string; label: string; items: StackItem[] }[]
  workflows: number
}) {
  if (extra.error) {
    return <Notice tone="rose" onRetry={extra.reload}>{failText(extra.error, "Couldn’t read the repository’s files.")}</Notice>
  }
  if (!extra.data) return <StackToolsLoading />
  if (extra.data.partial.includes("files")) {
    return <Notice onRetry={extra.reload}>GitHub wouldn’t list the repository’s files just now.</Notice>
  }
  if (groups.length === 0 && workflows === 0) {
    return <Notice>No dependency list or tooling file was found in the root of the repository, so there is nothing to read tools from.</Notice>
  }
  return <StackToolsFound groups={groups} workflows={workflows} />
}

function StackToolsPanel({ extra, groups, workflows, manifests }: {
  extra: PartState<Extra>
  groups: { kind: string; label: string; items: StackItem[] }[]
  workflows: number
  manifests: string[]
}) {
  return (
    <Block title="Tools found in the files" hint={manifests.length > 0 ? `Read ${manifests.join(" and ")}` : undefined}>
      <StackToolsContent extra={extra} groups={groups} workflows={workflows} />
    </Block>
  )
}

function StackReadmeTools({ names }: { names: string[] }) {
  if (names.length === 0) return null
  return (
    <div className="mt-8">
      <Block title="Also named in the README" hint="Mentioned, not confirmed by the files">
        <ToolChips items={names.map(name => ({ name }))} />
      </Block>
    </div>
  )
}

function StackSection({ core, extra }: { core: PartState<Insight>; extra: PartState<Extra> }) {
  const insight = core.data
  const data = extra.data
  const items = data?.stack.items ?? []
  const found = new Set(items.map(i => i.name.toLowerCase()))
  const readmeTools = (insight?.readme?.stack ?? []).filter(name => !found.has(name.toLowerCase()))
  const groups = STACK_KINDS.map(g => ({ ...g, items: items.filter(i => i.kind === g.kind) })).filter(g => g.items.length > 0)
  const workflows = data?.stack.workflows ?? 0
  const manifests = data?.stack.manifests ?? []

  return (
    <DSection id="stack" title="Tech stack" note="Languages GitHub counts, tools read from the files">
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <StackLanguagesPanel insight={insight} />
        <StackToolsPanel extra={extra} groups={groups} workflows={workflows} manifests={manifests} />
      </div>
      <StackReadmeTools names={readmeTools} />
    </DSection>
  )
}


// ─── Community ──────────────────────────────────────────────────────────────
const HEALTH_FILES: ReadonlyArray<{ key: keyof NonNullable<Extra["community"]>["files"]; label: string }> = [
  { key: "readme", label: "README" },
  { key: "license", label: "License" },
  { key: "codeOfConduct", label: "Code of conduct" },
  { key: "contributing", label: "Contributing" },
  { key: "issueTemplate", label: "Issue templates" },
  { key: "pullRequestTemplate", label: "PR template" },
]

function CommunityHealthCard({ community, url }: {
  community: NonNullable<Extra["community"]>
  url: string
}) {
  const [ref, seen] = useInView<HTMLDivElement>()
  const score = useCountUp(seen ? community.health : 0, 1000)

  return (
    <div ref={ref} className="tr-panel p-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="tr-label">Health score</div>
          <div className="tr-num mt-1 text-[24px] font-semibold leading-none tracking-[-0.02em] text-[var(--tr-fg)]">{Math.round(score)}%</div>
        </div>
        <ExternalA href={`${url}/community`} className="tr-link text-[12.5px]">
          What GitHub checks
        </ExternalA>
      </div>
      <meter className="sr-only" min={0} max={100} value={community.health} aria-label="Community health score">
        {community.health}%
      </meter>
      <div className="tr-meter tr-meter--lg mt-3" aria-hidden="true">
        <i style={{ transform: `scaleX(${seen ? community.health / 100 : 0})`, transition: "transform 1s cubic-bezier(.22,1,.36,1)" }} />
      </div>
      <ul className="mt-4 grid gap-x-6 sm:grid-cols-2">
        {HEALTH_FILES.map(file => {
          const has = community.files[file.key]
          return (
            <li key={file.key} className="flex items-center gap-2.5 border-t border-[var(--tr-line)] py-2 text-[13px]">
              <span aria-hidden="true" className={cx("grid size-5 shrink-0 place-items-center rounded-[5px] border", has ? "border-[var(--tr-ac-line)] bg-[var(--tr-ac-fill)] text-[var(--tr-ac)]" : "border-[var(--tr-line2)] text-[var(--tr-dim)]")}>
                {has ? <Check className="size-3" /> : <Minus className="size-3" />}
              </span>
              <span className={cx("min-w-0 flex-1 truncate", has ? "text-[var(--tr-fg)]" : "text-[var(--tr-mut)]")}>{file.label}</span>
              <span className="text-[12px] text-[var(--tr-dim)]">{has ? "Present" : "Missing"}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function HealthPanelContent({ part, url }: { part: PartState<Extra>; url: string }) {
  if (part.error) {
    return <Notice tone="rose" onRetry={part.reload}>{failText(part.error, "Couldn’t load the community profile.")}</Notice>
  }
  if (!part.data) return <Skel className="h-[210px] !rounded-[6px]" />
  if (part.data.partial.includes("community")) {
    return <Notice onRetry={part.reload}>GitHub wouldn’t return the community profile just now.</Notice>
  }
  const community = part.data.community
  if (!community) return <Notice>GitHub has no community profile for this repository.</Notice>
  return <CommunityHealthCard community={community} url={url} />
}

function HealthPanel({ part, url }: { part: PartState<Extra>; url: string }) {
  return (
    <Block title="Community profile" hint="GitHub’s own checklist">
      <HealthPanelContent part={part} url={url} />
    </Block>
  )
}

function SpeedTile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="tr-panel min-w-0 px-4 py-3.5">
      <div className="tr-label">{label}</div>
      <div className="tr-num mt-1.5 truncate text-[18px] font-semibold leading-tight text-[var(--tr-fg)]">{value}</div>
      <div className="mt-1 text-[12.5px] leading-snug text-[var(--tr-mut)]">{detail}</div>
    </div>
  )
}

function SpeedPanelContent({ part, flow, prs }: {
  part: PartState<Extra>
  flow: Extra["issueFlow"]
  prs: Extra["pulls"]["closed"]
}) {
  if (part.error) {
    return (
      <Notice tone="rose" onRetry={part.reload}>
        {failText(part.error, "Couldn’t load the response times.")}
      </Notice>
    )
  }
  if (!part.data) {
    return (
      <div className="grid gap-2.5 sm:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, i) => <Skel key={i} className="h-[92px] !rounded-[6px]" />)}
      </div>
    )
  }

  return (
    <>
      <div className="grid gap-2.5 sm:grid-cols-3">
        <SpeedTile label="Issues close in" value={flow?.medianDays != null ? formatSpan(flow.medianDays) : "n/a"} detail={flow ? `median of the last ${plural(flow.sample, "closed issue")}` : "no closed issues found"} />
        <SpeedTile label="Pull requests merge in" value={prs?.medianDays != null ? formatSpan(prs.medianDays) : "n/a"} detail={prs && prs.merged > 0 ? `median of ${plural(prs.merged, "merged pull request")}` : "no merged pull requests found"} />
        <SpeedTile label="Closed PRs merged" value={prs ? `${Math.round((prs.merged / Math.max(prs.sample, 1)) * 100)}%` : "n/a"} detail={prs ? `${prs.merged} of the last ${plural(prs.sample, "closed pull request")}` : "no closed pull requests found"} />
      </div>
      {part.data.partial.some(p => p === "closed issues" || p === "pulls") ? (
        <p className="mt-2 text-[12.5px] text-[var(--tr-rose)]">GitHub wouldn’t return some of these just now. Try again to fill them in.</p>
      ) : null}
    </>
  )
}

function SpeedPanel({ part }: { part: PartState<Extra> }) {
  const data = part.data
  const flow = data?.issueFlow ?? null
  const prs = data?.pulls.closed ?? null
  return (
    <Block title="How fast it moves" hint="From the latest closed items">
      <SpeedPanelContent part={part} flow={flow} prs={prs} />
    </Block>
  )
}


function ContributorBars({ list, total }: { list: Insight["contributors"]; total: number | null }) {
  const [ref, seen] = useInView<HTMLUListElement>()
  const max = Math.max(1, ...list.map(c => c.contributions))
  if (list.length === 0) return <Notice>GitHub lists no contributors for this repository.</Notice>
  return (
    <div>
      <ul ref={ref} className="space-y-0.5">
        {list.map((c, i) => (
          <li key={c.login}>
            <ExternalA href={`https://github.com/${encodeURIComponent(c.login)}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-[6px] px-2 py-1.5 transition-colors hover:bg-[var(--tr-ac-wash)]">
              <Avatar src={c.avatarUrl} name={c.login} size={26} />
              <span className="min-w-0">
                <span className="block truncate text-[13px] text-[var(--tr-fg)]">{c.login}</span>
                <span className="tr-meter mt-1.5 block">
                  <i style={{ transform: `scaleX(${seen ? c.contributions / max : 0})`, transition: "transform .9s cubic-bezier(.22,1,.36,1)", transitionDelay: `${i * 60}ms` }} />
                </span>
              </span>
              <span className="tr-num text-[12.5px] text-[var(--tr-fg)]" title={`${grouped(c.contributions)} contributions`}>
                {compact(c.contributions)}
              </span>
            </ExternalA>
          </li>
        ))}
      </ul>
      <p className="mt-2 px-2 text-[12px] text-[var(--tr-dim)]">
        Commits on the default branch.{total !== null && total > list.length ? ` ${grouped(total)} people have contributed in all.` : ""}
      </p>
    </div>
  )
}

function CommunitySection({ core, extra, url }: { core: PartState<Insight>; extra: PartState<Extra>; url: string }) {
  const insight = core.data
  return (
    <DSection id="community" title="Community" note="Who works on it and how it is looked after">
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="min-w-0 space-y-8">
          <HealthPanel part={extra} url={url} />
          <SpeedPanel part={extra} />
        </div>
        <Block title="Top contributors" hint={extra.data?.contributorsCount != null ? `${grouped(extra.data.contributorsCount)} in all` : undefined}>
          {!insight ? (
            <div className="space-y-3" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skel key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : insight.partial.includes("contributors") && insight.contributors.length === 0 ? (
            <Notice onRetry={core.reload}>GitHub wouldn’t return the contributors just now.</Notice>
          ) : (
            <ContributorBars list={insight.contributors} total={extra.data?.contributorsCount ?? null} />
          )}
        </Block>
      </div>
    </DSection>
  )
}

// ─── About (README text) ────────────────────────────────────────────────────
function AboutReadmeContent({ readme }: {
  readme: NonNullable<Insight["readme"]>
}) {
  return (
    <div className="space-y-8">
      <AboutReadmeSections readme={readme} />
    </div>
  )
}

function AboutReadmeSections({ readme }: { readme: NonNullable<Insight["readme"]> }) {
  return (
    <>
      {readme.why ? (
        <Block title="Why it exists" from={readme.why.from}>
          <p className="tr-prose break-words">{readme.why.text}</p>
        </Block>
      ) : null}
      {readme.useCases || readme.features ? (
        <div className={cx("grid gap-x-10 gap-y-8", readme.useCases && readme.features && "lg:grid-cols-2")}>
          {readme.useCases ? (
            <Block title="Where you could use it" from={readme.useCases.from}>
              <Bullets items={readme.useCases.items} />
            </Block>
          ) : null}
          {readme.features ? (
            <Block title="What it can do" from={readme.features.from}>
              <Bullets items={readme.features.items} />
            </Block>
          ) : null}
        </div>
      ) : null}
    </>
  )
}

function AboutEmptyState({ url, readmeUnavailable }: { url: string; readmeUnavailable: boolean }) {
  return (
    <Notice>
      {readmeUnavailable ? "The README couldn’t be read just now." : "The README has no sections about why it exists, where to use it or what it can do that could be read."}{" "}
      <ExternalA href={`${url}#readme`}>Read it on GitHub</ExternalA>
    </Notice>
  )
}

function AboutLoadingState() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <Skel className="h-4 w-32" />
      <Skel className="h-3.5 w-full" />
      <Skel className="h-3.5 w-4/5" />
      <Skel className="h-3.5 w-3/5" />
    </div>
  )
}

function AboutContent({ core, readme, url }: {
  core: PartState<Insight>
  readme: Insight["readme"]
  url: string
}) {
  if (!core.data) return <AboutLoadingState />
  const none = !readme?.why && !readme?.useCases && !readme?.features
  if (none) return <AboutEmptyState url={url} readmeUnavailable={core.data.partial.includes("readme")} />
  return readme ? <AboutReadmeContent readme={readme} /> : null
}

function AboutSection({ core, url }: { core: PartState<Insight>; url: string }) {
  const readme = core.data?.readme ?? null
  return (
    <DSection id="about" title="About" note="Text from the README, with the heading each part came from">
      <AboutContent core={core} readme={readme} url={url} />
    </DSection>
  )
}


// ─── Issues ─────────────────────────────────────────────────────────────────
function IssueRow({ issue, now }: { issue: InsightIssue; now: number }) {
  return (
    <li className="tr-issue">
      <div className="min-w-0">
        <ExternalA href={issue.url} className="tr-link block break-words text-[13.5px] font-medium leading-snug">
          <span className="tr-num text-[var(--tr-dim)]">#{issue.number}</span> {issue.title}
        </ExternalA>
        {issue.labels.length > 0 ? (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {issue.labels.slice(0, 4).map(label => (
              <span key={label.name} className="tr-chip !h-[22px] !text-[12px]">
                <i aria-hidden="true" className="inline-block size-2 shrink-0 rounded-[2px]" style={{ background: labelColor(label.color) }} />
                <span className="max-w-[160px] truncate">{label.name}</span>
              </span>
            ))}
          </span>
        ) : null}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--tr-dim)]">
          <span>
            Opened {timeAgo(issue.createdAt, now)} by {issue.author || "someone"}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="size-3" aria-hidden="true" />
            {issue.comments}
            <span className="sr-only"> comments</span>
          </span>
        </span>
      </div>
      <div className="flex shrink-0 items-start gap-1.5">
        <a className="tr-btn tr-btn--sm" href={gitlenseHref(issue.url)} target="_blank" rel="noopener noreferrer" aria-label={`Open issue ${issue.number} in GitLense, new tab`}>
          <Telescope aria-hidden="true" /> GitLense
        </a>
        <a className="tr-btn tr-btn--sm tr-btn--icon" href={issue.url} target="_blank" rel="noopener noreferrer" aria-label={`Open issue ${issue.number} on GitHub, new tab`} title="Open on GitHub">
          <ExternalLink aria-hidden="true" />
        </a>
      </div>
    </li>
  )
}

function IssueList({ title, hint, issues, empty, now }: { title: string; hint?: string; issues: InsightIssue[]; empty: string; now: number }) {
  return (
    <Block title={title} hint={hint}>
      {issues.length > 0 ? (
        <ul className="tr-panel overflow-hidden">
          {issues.map(issue => (
            <IssueRow key={issue.number} issue={issue} now={now} />
          ))}
        </ul>
      ) : (
        <p className="rounded-[6px] border border-[var(--tr-line)] bg-[var(--tr-s1)] px-4 py-5 text-[13px] text-[var(--tr-mut)]">{empty}</p>
      )}
    </Block>
  )
}

function IssuesSection({ core, extra, url, now }: { core: PartState<Insight>; extra: PartState<Extra>; url: string; now: number }) {
  const insight = core.data
  const open = insight?.repo.openIssues ?? null
  const pulls = extra.data?.pulls.open ?? null
  const issues = open === null ? null : pulls === null ? open : Math.max(0, open - pulls)
  return (
    <DSection id="issues" title="Issues" note="Open on GitHub, or read them in GitLense">
      <div className="space-y-8">
        <div className="tr-panel flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-4">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div>
              <div className="tr-num text-[20px] font-semibold leading-none text-[var(--tr-fg)]">{issues === null ? "…" : grouped(issues)}</div>
              <div className="mt-1.5 text-[12.5px] text-[var(--tr-mut)]">{pulls === null ? "open issues and pull requests" : "open issues"}</div>
            </div>
            {pulls !== null ? (
              <div>
                <div className="tr-num text-[20px] font-semibold leading-none text-[var(--tr-fg)]">{grouped(pulls)}</div>
                <div className="mt-1.5 text-[12.5px] text-[var(--tr-mut)]">open pull requests</div>
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <ExternalA href={`${url}/issues`} className="tr-btn">
              <ExternalLink aria-hidden="true" /> Issues on GitHub
            </ExternalA>
            <ExternalA href={`${url}/pulls`} className="tr-btn">
              <GitPullRequest aria-hidden="true" /> Pull requests
            </ExternalA>
            <a className="tr-btn tr-btn--primary whitespace-nowrap" href={gitlenseHref(url)} target="_blank" rel="noopener noreferrer">
              <Telescope aria-hidden="true" /> Open in GitLense
            </a>
          </div>
        </div>

        {!insight ? (
          <ListSkeleton rows={4} />
        ) : (
          <>
            {insight.partial.includes("issues") ? <p className="text-[12.5px] text-[var(--tr-rose)]">GitHub wouldn’t return the issue lists just now. Some may be missing.</p> : null}
            <IssueList title="Good first issues" hint="Labelled “good first issue”" issues={insight.issues.goodFirst} empty="No open issue carries the “good first issue” label." now={now} />
            <IssueList title="Recent issues" hint="Newest first, pull requests left out" issues={insight.issues.recent} empty="There are no open issues." now={now} />
          </>
        )}
      </div>
    </DSection>
  )
}

// ─── Start ──────────────────────────────────────────────────────────────────
function CommandLine({ line }: { line: string }) {
  return (
    <div className="relative">
      <code className="tr-cmd tr-scroll">
        <span aria-hidden="true" className="select-none text-[var(--tr-dim)]">$ </span>
        {line}
      </code>
      <CopyButton text={line} label="Copy command" className="absolute right-1.5 top-1/2 -translate-y-1/2" />
    </div>
  )
}

function StartSection({ core, extra, url }: { core: PartState<Insight>; extra: PartState<Extra>; url: string }) {
  const insight = core.data
  const repo = insight?.repo ?? null
  const readme = insight?.readme ?? null
  const start = readme?.start
  const release = extra.data?.releases[0] ?? insight?.release ?? null
  const links: Array<{ label: string; href: string }> = [
    ...(repo?.homepage ? [{ label: "Homepage", href: repo.homepage }] : []),
    { label: "README on GitHub", href: `${url}#readme` },
    ...(release ? [{ label: `Release ${release.tag}`, href: release.url }] : []),
    { label: "Contribution graph", href: `${url}/graphs/contributors` },
    { label: "Dependency graph", href: `${url}/network/dependencies` },
    { label: "Security policy", href: `${url}/security` },
  ]
  return (
    <DSection id="start" title="Start" note="Commands copied from the README, and where to look next">
      {!insight ? (
        <div className="space-y-2" aria-hidden="true">
          <Skel className="h-10 w-full" />
          <Skel className="h-10 w-full" />
        </div>
      ) : (
        <div className="space-y-8">
          <Block title="Run it" from={start?.from}>
            {start ? (
              <div className="space-y-2">
                {start.lines.map((line, i) => (
                  <CommandLine key={line} line={line} />
                ))}
              </div>
            ) : (
              <Notice>The README has no install or quick start section whose commands could be read. Open it on GitHub for the steps.</Notice>
            )}
          </Block>

          <Block title="Links">
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {links.map(link => (
                <li key={link.label}>
                  <ExternalA href={link.href} className="tr-opt !min-h-[40px] text-[13px] text-[var(--tr-fg)]">
                    <span className="min-w-0 flex-1 truncate">{link.label}</span>
                    <ArrowUpRight className="size-3.5 shrink-0 text-[var(--tr-dim)]" aria-hidden="true" />
                  </ExternalA>
                </li>
              ))}
            </ul>
          </Block>

          {readme && readme.outline.length > 0 ? (
            <Block title="In the README" hint="Headings, in order">
              <ol className="columns-1 gap-8 text-[13px] text-[var(--tr-mut)] sm:columns-2">
                {readme.outline.slice(0, 18).map((heading, i) => (
                  <li key={`${i}-${heading}`} className="break-inside-avoid truncate py-1" title={heading}>
                    {heading}
                  </li>
                ))}
              </ol>
            </Block>
          ) : null}
        </div>
      )}
    </DSection>
  )
}

// ─── The panel ──────────────────────────────────────────────────────────────
// Keeps `active` on the section nearest the top of the scroller, and scrolls to one when its button is pressed.
function useScrollSpy(scroller: { current: HTMLElement | null }, enabled: boolean, resetKey: string) {
  const reduce = useReducedMotion()
  const [active, setActive] = useState<SectionKey>("overview")
  const [forKey, setForKey] = useState(resetKey)
  if (forKey !== resetKey) {
    setForKey(resetKey)
    setActive("overview")
  }
  // While a jump is scrolling, the sections it passes do not take over the highlight.
  const lockUntil = useRef(0)

  useEffect(() => {
    const root = scroller.current
    if (!enabled || !root) return
    const inBand = new Set<string>()
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.sec ?? ""
          if (entry.isIntersecting) inBand.add(key)
          else inBand.delete(key)
        }
        if (performance.now() < lockUntil.current) return
        const first = SECTION_KEYS.find(k => inBand.has(k))
        if (first) setActive(first)
      },
      { root, rootMargin: "-48px 0px -62% 0px" }
    )
    root.querySelectorAll<HTMLElement>("[data-sec]").forEach(el => observer.observe(el))
    // The last section can be too short to reach the top band, so the bottom of the page counts as being in it.
    const onScroll = () => {
      if (performance.now() < lockUntil.current) return
      if (root.scrollTop > 0 && root.scrollHeight - root.scrollTop - root.clientHeight < 8) setActive(SECTION_KEYS[SECTION_KEYS.length - 1])
    }
    root.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      observer.disconnect()
      root.removeEventListener("scroll", onScroll)
    }
  }, [scroller, enabled, resetKey])

  const jump = (key: SectionKey) => {
    const root = scroller.current
    const el = root?.querySelector<HTMLElement>(`[data-sec="${key}"]`)
    if (!root || !el) return
    lockUntil.current = performance.now() + 900
    setActive(key)
    const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 52
    root.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" })
  }
  return [active, jump] as const
}

function DetailsSheetHeader({
  owner, repoName, description, core, row, repo, known, language, license, activity, pushedAt,
  archived, saved, saveTarget, shareUrl, index, rows, now, onSave, onNavigate,
}: {
  owner: string
  repoName: string
  description: string
  core: PartState<Insight>
  row: Row | null
  repo: Insight["repo"] | null
  known: boolean
  language: string | null
  license: string | null
  activity: ReturnType<typeof activityOf> | null
  pushedAt: string | null
  archived: boolean
  saved: boolean
  saveTarget: GithubRepo | null
  shareUrl: string
  index: number
  rows: Row[]
  now: number
  onSave: (repo: GithubRepo) => void
  onNavigate: (fullName: string) => void
}) {
  const go = (delta: number) => {
    const target = rows[index + delta]
    if (target) onNavigate(target.fullName)
  }

  return (
    <SheetHeader className="gap-0 border-b border-[var(--tr-line)] p-0">
      <div className="flex items-start gap-3.5 px-4 pb-3 pt-4 sm:px-8 sm:pt-5">
        <Avatar src={row?.avatar ?? repo?.owner.avatarUrl ?? ""} name={owner} size={48} eager />
        <div className="min-w-0 flex-1">
          <SheetTitle className="tr-clamp3 min-w-0 text-[17px] font-normal leading-tight tracking-tight" title={`${owner}/${repoName}`}>
            <span className="inline-block max-w-[45%] truncate align-bottom text-[var(--tr-dim)]">{owner}</span>
            <span className="text-[var(--tr-dim)]">/</span>
            <wbr />
            <span className="font-semibold text-[var(--tr-fg)]">{repoName}</span>
          </SheetTitle>
          <SheetDescription className="tr-clamp2 mt-1 text-[13.5px] leading-snug text-[var(--tr-mut)]">{description || (core.data ? "No description" : core.error ? "Couldn’t load this repository" : "Loading")}</SheetDescription>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" className="tr-btn tr-btn--ghost tr-btn--icon tr-btn--sm" onClick={() => go(-1)} disabled={index <= 0} aria-label="Previous repository" title="Previous in the list">
            <ChevronLeft aria-hidden="true" />
          </button>
          <button type="button" className="tr-btn tr-btn--ghost tr-btn--icon tr-btn--sm" onClick={() => go(1)} disabled={index < 0 || index >= rows.length - 1} aria-label="Next repository" title="Next in the list">
            <ChevronRight aria-hidden="true" />
          </button>
          <SheetClose asChild>
            <button type="button" className="tr-btn tr-btn--ghost tr-btn--icon tr-btn--sm" aria-label="Close details">
              <X aria-hidden="true" />
            </button>
          </SheetClose>
        </div>
      </div>

      {/* The numbers are all in the Overview, so a phone leaves the chips out of the header. */}
      <div className="hidden flex-wrap items-center gap-2 px-4 sm:flex sm:px-8">
        {known ? (
          <span className="tr-chip !h-7 !gap-2 !px-2.5 !text-[12.5px] !text-[var(--tr-fg)]">
            <LangLogo name={language} size={14} />
            {language ?? DOCS_LANGUAGE}
          </span>
        ) : null}
        {license ? (
          <span className="tr-chip !h-7 !px-2.5 !text-[12.5px]">
            <Scale className="size-3.5" aria-hidden="true" />
            {license}
          </span>
        ) : null}
        {activity ? (
          <span className="tr-chip tr-chip--tone !h-7 !px-2.5 !text-[12.5px]" style={cssVars({ "--c": TONE_VAR[activity.tone] })}>
            {activity.label}, pushed {timeAgo(pushedAt, now)}
          </span>
        ) : null}
        {archived ? (
          <span className="tr-chip tr-chip--tone !h-7 !px-2.5 !text-[12.5px]" style={cssVars({ "--c": "var(--tr-amber)" })}>
            <Archive className="size-3.5" aria-hidden="true" />
            Archived
          </span>
        ) : null}
        {repo?.isFork ? <span className="tr-chip !h-7 !px-2.5 !text-[12.5px]">Fork</span> : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 px-4 pb-4 pt-3 sm:px-8">
        <a className="tr-btn tr-btn--primary whitespace-nowrap" href={gitlenseHref(`https://github.com/${owner}/${repoName}`)} target="_blank" rel="noopener noreferrer">
          <Telescope aria-hidden="true" /> Open in GitLense
        </a>
        <ExternalA href={`https://github.com/${owner}/${repoName}`} className="tr-btn max-sm:!w-10 max-sm:!px-0">
          <GithubMark /> <span className="max-sm:sr-only">GitHub</span>
        </ExternalA>
        <button type="button" className="tr-btn max-sm:!w-10 max-sm:!px-0" aria-pressed={saved} disabled={!saveTarget} onClick={() => saveTarget && onSave(saveTarget)}>
          <Bookmark className={saved ? "fill-current" : undefined} aria-hidden="true" /> <span className="max-sm:sr-only">{saved ? "Saved" : "Save"}</span>
        </button>
        <CopyButton text={shareUrl} label="Copy link to this panel" size="md" />
      </div>
    </SheetHeader>
  )
}

function DetailsSheetBody({
  scrollerRef, navRef, core, history, extra, active, jump, name, issueBadge, row, url, createdAt, now,
}: {
  scrollerRef: RefObject<HTMLDivElement | null>
  navRef: RefObject<HTMLElement | null>
  core: PartState<Insight>
  history: PartState<History>
  extra: PartState<Extra>
  active: string
  jump: (key: SectionKey) => void
  name: string
  issueBadge: number | null
  row: Row | null
  url: string
  createdAt: string
  now: number
}) {
  return (
    <div ref={scrollerRef} role="region" aria-label={`Details of ${name}`} tabIndex={0} className="tr-scroll tr-f min-h-0 flex-1 overflow-y-auto">
      {core.error ? (
        <div className="px-4 py-8 sm:px-8">
          <ErrorBox error={core.error} onRetry={core.reload} title={core.error.status === 404 ? "Repository not found" : undefined} compactMode />
        </div>
      ) : (
        <>
          <nav ref={navRef} aria-label="Sections of this page" className="tr-jump tr-scroll" onKeyDown={rovingKeyDown}>
            {SECTIONS.map(section => (
              <button key={section.key} type="button" data-roving="" tabIndex={active === section.key ? 0 : -1} aria-current={active === section.key ? "true" : undefined} onClick={() => jump(section.key)}>
                {section.label}
                {section.key === "issues" && issueBadge !== null ? <span className="tr-num ml-1.5 text-[12px] text-[var(--tr-dim)]">{compact(issueBadge)}</span> : null}
              </button>
            ))}
          </nav>

          <div className="space-y-14 px-4 pb-16 pt-6 sm:px-8">
            <OverviewSection core={core} extra={extra} row={row} fallbackDescription={row?.description ?? ""} now={now} />
            <StarsSection part={history} createdAt={createdAt} now={now} />
            <AboutSection core={core} url={url} />
            <ActivitySection history={history} extra={extra} now={now} />
            <StackSection core={core} extra={extra} />
            <CommunitySection core={core} extra={extra} url={url} />
            <IssuesSection core={core} extra={extra} url={url} now={now} />
            <StartSection core={core} extra={extra} url={url} />
            <p className="border-t border-[var(--tr-line)] pt-4 text-[12px] leading-relaxed text-[var(--tr-dim)]">
              Every number is GitHub’s. Sections marked “From” are the repository’s own README text, picked out by heading, and the tools come from the files in its root. Nothing here is generated.
            </p>
          </div>
        </>
      )}
    </div>
  )
}

function buildDetailsSheetModel({
  name, rows, core, extra, hasMounted, isSaved, now,
}: {
  name: string
  rows: Row[]
  core: PartState<Insight>
  extra: PartState<Extra>
  hasMounted: boolean
  isSaved: (repo: GithubRepo) => boolean
  now: number
}) {
  const index = rows.findIndex(row => row.fullName.toLowerCase() === name.toLowerCase())
  const row = index >= 0 ? rows[index] : null
  const repo = core.data?.repo ?? null
  const [owner = "", repoName = ""] = name.split("/")
  const url = `https://github.com/${name}`
  const description = repo?.description ?? row?.description ?? ""
  const known = repo !== null || row !== null
  const language = repo?.language ?? row?.language ?? null
  const license = repo?.license ?? row?.license ?? null
  const archived = repo?.archived ?? row?.archived ?? false
  const pushedAt = repo?.pushedAt ?? row?.pushedAt ?? null
  const createdAt = repo?.createdAt ?? row?.createdAt ?? ""
  const openAll = repo?.openIssues ?? row?.issues ?? null
  const pulls = extra.data?.pulls.open ?? null
  const issueBadge = openAll === null ? null : pulls === null ? openAll : Math.max(0, openAll - pulls)
  const saveTarget = row?.repo ?? (repo ? repoFromInsight(repo) : null)
  const saved = saveTarget ? isSaved(saveTarget) : false
  const shareUrl = hasMounted ? window.location.href : ""
  const activity = pushedAt ? activityOf(pushedAt, now) : null
  return { index, row, repo, owner, repoName, url, description, known, language, license, archived, pushedAt, createdAt, issueBadge, saveTarget, saved, shareUrl, activity }
}

function DetailsSheet({
  fullName,
  onClose,
  rows,
  now,
  isSaved,
  onSave,
  onNavigate,
}: {
  fullName: string
  onClose: () => void
  rows: Row[]
  now: number
  isSaved: (repo: GithubRepo) => boolean
  onSave: (repo: GithubRepo) => void
  onNavigate: (fullName: string) => void
}) {
  const open = fullName !== ""
  // The last repository stays in place while the panel slides out, so it never flashes empty.
  const [shown, setShown] = useState(fullName)
  if (fullName && fullName !== shown) setShown(fullName)
  const name = fullName || shown

  const hasMounted = useHasMounted()
  const reduce = useReducedMotion()
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const navRef = useRef<HTMLElement | null>(null)
  const settled = useSettled(name, 320)
  const heavy = open && settled === name
  const core = useRepoPart<Insight>(insightCache, "core", name, open)
  const history = useRepoPart<History>(historyCache, "history", name, heavy)
  const extra = useRepoPart<Extra>(extraCache, "extra", name, heavy)
  const [active, jump] = useScrollSpy(scrollerRef, open, name)

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: 0 })
  }, [name])

  useEffect(() => {
    const nav = navRef.current
    const button = nav?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!nav || !button) return
    nav.scrollTo({ left: button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" })
  }, [active, reduce])

  const model = buildDetailsSheetModel({ name, rows, core, extra, hasMounted, isSaved, now })
  const { index, row, repo, owner, repoName, url, description, known, language, license, archived, pushedAt, createdAt, issueBadge, saveTarget, saved, shareUrl, activity } = model

  return (
    <Sheet open={open} onOpenChange={next => !next && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="tr-root tr-sheet gap-0 border-[var(--tr-line2)] bg-[var(--tr-bg)] p-0 text-[var(--tr-fg)]"
        style={{ width: "min(100vw, 980px)", maxWidth: "none" }}
        onOpenAutoFocus={event => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).focus()
        }}
        // Nothing here is a trigger the dialog could return to, so focus goes back to the row that was open.
        onCloseAutoFocus={event => {
          const label = `Open details for ${name}`.toLowerCase()
          const target = Array.from(document.querySelectorAll<HTMLElement>("button[aria-label^='Open details for ']")).find(button => button.getAttribute("aria-label")?.toLowerCase() === label)
          if (target) {
            event.preventDefault()
            target.focus()
          }
        }}
      >
        <DetailsSheetHeader
          owner={owner}
          repoName={repoName}
          description={description}
          core={core}
          row={row}
          repo={repo}
          known={known}
          language={language}
          license={license}
          activity={activity}
          pushedAt={pushedAt}
          archived={archived}
          saved={saved}
          saveTarget={saveTarget}
          shareUrl={shareUrl}
          index={index}
          rows={rows}
          now={now}
          onSave={onSave}
          onNavigate={onNavigate}
        />
        <DetailsSheetBody
          scrollerRef={scrollerRef}
          navRef={navRef}
          core={core}
          history={history}
          extra={extra}
          active={active}
          jump={jump}
          name={name}
          issueBadge={issueBadge}
          row={row}
          url={url}
          createdAt={createdAt}
          now={now}
        />
      </SheetContent>
    </Sheet>
  )
}


// ─── Page ───────────────────────────────────────────────────────────────────
function buildTrendingFilterMeta(params: Params) {
  const { mode, windowKey, language, stars, pushed, hideArchived, q } = params
  const searching = q !== ""
  const filters: ListFilters = { mode, windowKey, language, stars, pushed, hideArchived }
  const effective: ListFilters = searching ? { ...DEFAULT_FILTERS, language } : filters
  const activeCount =
    (effective.mode !== DEFAULT_PARAMS.mode ? 1 : 0) +
    (effective.mode === "recent" && effective.windowKey !== DEFAULT_PARAMS.windowKey ? 1 : 0) +
    (effective.language ? 1 : 0) +
    (effective.stars ? 1 : 0) +
    (effective.pushed ? 1 : 0) +
    (effective.hideArchived ? 1 : 0)
  const modeLabel = MODES.find(item => item.value === mode)?.label ?? ""
  const windowLabel = WINDOWS.find(item => item.value === windowKey)?.label ?? ""
  const scope = `${modeLabel}${mode === "recent" ? `, created in the last ${windowLabel}` : ""}${language ? `, ${language}` : ""}`
  return { searching, filters, effective, activeCount, scope }
}

function useTrendingPageController() {
  const hasMounted = useHasMounted()
  const [params, setParams] = useTrendingParams()
  const { mode, windowKey, language, sort, dir, view, q, repo } = params
  const meta = buildTrendingFilterMeta(params)
  const list = useRepoList({ enabled: hasMounted, filters: meta.filters, q })

  // One reading of the clock per visit, so every "3h ago" on the page agrees.
  const [now] = useState(() => Date.now())
  const { isSaved, toggle } = useBookmarks()
  const [hotKey, setHotKey] = useState<string | null>(null)
  const [flashKey, setFlashKey] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  // null = follow the screen size (open from 768px, folded on phones); a boolean = the visitor chose.
  const [overviewChoice, setOverviewChoice] = useState<boolean | null>(null)
  const isWide = useMediaQuery("(min-width: 768px)")
  const overviewOpen = overviewChoice ?? isWide
  const showBackToTop = useScrolledPast(720)

  // "/" jumps to the search box, as on GitHub. Ignored while typing in a field and while a panel is open.
  useEffect(() => {
    if (repo) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.closest('[role="dialog"],[role="menu"],[role="listbox"],[aria-modal="true"]'))) return
      event.preventDefault()
      document.getElementById(SEARCH_INPUT_ID)?.focus()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [repo])

  // GitHub can return the same repository on two pages when ranks shift between requests, so duplicates are dropped.
  const rows = useMemo(() => {
    const seen = new Set<string>()
    const unique: Row[] = []
    for (const item of list.repos) {
      const row = toRow(item, now)
      if (!row.fullName || seen.has(row.key)) continue
      seen.add(row.key)
      unique.push(row)
    }
    return sortRows(unique, sort, dir)
  }, [list.repos, now, sort, dir])

  const initialLoading = list.loading && rows.length === 0
  const listError = list.error
  const empty = !list.loading && !listError && list.page > 0 && rows.length === 0

  const resetFilters = () => setParams(meta.searching ? { language: "" } : { ...DEFAULT_FILTERS })
  const changeFilters = (patch: Partial<ListFilters>) => setParams(patch)

  const openByName = useCallback((fullName: string) => setParams({ repo: fullName }), [setParams])
  const openRow = useCallback((row: Row) => openByName(row.fullName), [openByName])
  const openByKey = useCallback(
    (key: string) => {
      const row = rows.find(item => item.key === key)
      if (row) openByName(row.fullName)
    },
    [rows, openByName]
  )
  const closeDetails = useCallback(() => {
    const row = rows.find(item => item.fullName.toLowerCase() === repo.toLowerCase())
    setParams({ repo: "" })
    // The row you came from lights up for a moment, so you can find your place again.
    if (row) {
      setFlashKey(row.key)
      window.setTimeout(() => setFlashKey(current => (current === row.key ? null : current)), 1400)
    }
  }, [rows, repo, setParams])

  const sortBy = (key: SortKey) => (key === sort ? setParams({ dir: dir === "desc" ? "asc" : "desc" }) : setParams({ sort: key, dir: defaultDir(key) }))

  return {
    params, setParams, ...meta, list, now, isSaved, toggle, hotKey, setHotKey, flashKey, setFlashKey,
    filtersOpen, setFiltersOpen, overviewOpen, setOverviewChoice, showBackToTop, rows, initialLoading,
    listError, empty, resetFilters, changeFilters, openByName, openRow, openByKey, closeDetails, sortBy,
  }
}

function TrendingFilterTrigger({ activeCount }: { activeCount: number }) {
  return (
    <button type="button" className="tr-btn tr-xl-hide">
      <SlidersHorizontal aria-hidden="true" />
      Filters
      {activeCount > 0 ? (
        <span className="tr-num rounded-[4px] bg-[var(--tr-ac)] px-1.5 py-0.5 text-[12px] font-semibold leading-none text-[var(--tr-ac-ink)]">
          {activeCount}
          <span className="sr-only"> active</span>
        </span>
      ) : null}
    </button>
  )
}

function TrendingDesktopFilters({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  return (
    <aside className="hidden xl:sticky xl:top-20 xl:block xl:self-start" aria-label="Filters">
      <div className="tr-panel tr-scroll max-h-[calc(100dvh-6.5rem)] overflow-y-auto p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="tr-title flex items-center gap-2">
            <SlidersHorizontal className="size-3.5 text-[var(--tr-ac)]" aria-hidden="true" />
            Filters
            {page.activeCount > 0 ? <span className="tr-num rounded-[4px] bg-[var(--tr-ac-fill)] px-1.5 py-0.5 text-[12px] font-semibold leading-none text-[var(--tr-ac)]">{page.activeCount}</span> : null}
          </h2>
          <button type="button" className="tr-btn tr-btn--ghost tr-btn--sm" onClick={page.resetFilters} disabled={page.activeCount === 0}>
            <RotateCcw aria-hidden="true" /> Reset
          </button>
        </div>
        <FilterPanel values={page.filters} onChange={page.changeFilters} searchActive={page.searching} />
      </div>
    </aside>
  )
}

function TrendingStatusText({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  const { initialLoading, searching, rows, scope, params } = page
  const { q, language } = params
  if (initialLoading) return <>Loading repositories</>
  const loaded = rows.length > 0 ? <span className="ml-3 text-[var(--tr-dim)]"><span className="sr-only">. </span>{plural(rows.length, "repository", "repositories")} loaded</span> : null
  return searching ? (
    <>
      Results for <span className="text-[var(--tr-fg)]">“{q}”</span>
      {language ? ` in ${language}` : ""}
      {loaded}
    </>
  ) : (
    <>
      <span className="text-[var(--tr-fg)]">{scope}</span>
      {loaded}
    </>
  )
}

function TrendingResultsToolbar({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <p className="min-w-0 flex-1 basis-full truncate text-[13px] text-[var(--tr-mut)] sm:basis-0" role="status" aria-live="polite">
        <TrendingStatusText page={page} />
      </p>
      {page.searching ? (
        <button type="button" className="tr-btn" onClick={() => page.setParams({ q: "" })}>
          <ChevronLeft aria-hidden="true" /> Back to trending
        </button>
      ) : null}
      <FiltersSheet
        open={page.filtersOpen}
        onOpenChange={page.setFiltersOpen}
        trigger={<TrendingFilterTrigger activeCount={page.activeCount} />}
        values={page.filters}
        onChange={page.changeFilters}
        onReset={page.resetFilters}
        canReset={page.activeCount > 0}
        activeCount={page.activeCount}
        searchActive={page.searching}
      />
      <SortMenu sort={page.params.sort} dir={page.params.dir} onChange={patch => page.setParams(patch)} partial={page.list.hasMore} />
      <ViewToggle view={page.params.view} onChange={next => page.setParams({ view: next })} />
    </div>
  )
}

function TrendingResultsBody({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  const { initialLoading, listError, empty, searching, params, rows, list } = page
  if (initialLoading) return params.view === "board" ? <BoardSkeleton /> : <CardsSkeleton />
  if (listError && rows.length === 0) return <ErrorBox error={listError} onRetry={list.reload} />
  if (empty) return searching
    ? <EmptySearch query={params.q} onBack={() => page.setParams({ q: "" })} />
    : <EmptyFilters onReset={page.resetFilters} />

  const save = (row: Row) => page.toggle("repo", { ...(row.repo as RepoWithBlurb), savedFrom: "trending" })
  const saved = (row: Row) => page.isSaved("repo", row.repo)
  return (
    <>
      {params.view === "board" ? (
        <Board rows={rows} sort={params.sort} dir={params.dir} onSort={page.sortBy} hotKey={page.hotKey} flashKey={page.flashKey} now={page.now} busy={list.loading} isSaved={saved} onSave={save} onOpen={page.openRow} onHot={page.setHotKey} />
      ) : (
        <Cards rows={rows} hotKey={page.hotKey} flashKey={page.flashKey} now={page.now} busy={list.loading} isSaved={saved} onSave={save} onOpen={page.openRow} onHot={page.setHotKey} />
      )}
      {rows.length > 0 ? <LoadMore shown={rows.length} hasMore={list.hasMore} loading={list.loadingMore || list.loading} error={listError} page={list.page} onMore={list.loadMore} /> : null}
    </>
  )
}

function TrendingResultsSection({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  return (
    <section aria-labelledby="trending-results-heading" className="min-w-0">
      <h2 id="trending-results-heading" className="sr-only">{page.searching ? "Search results" : "Trending repositories"}</h2>
      <TrendingResultsToolbar page={page} />
      <ActiveFilters values={page.effective} onChange={page.changeFilters} onReset={page.resetFilters} />
      <Overview
        rows={page.rows}
        loading={page.initialLoading}
        open={page.overviewOpen}
        onToggle={() => page.setOverviewChoice(!page.overviewOpen)}
        now={page.now}
        hotKey={page.hotKey}
        onHot={page.setHotKey}
        onOpen={page.openByKey}
        language={page.params.language}
        canPick
        onPickLanguage={next => page.setParams({ language: next })}
      />
      <TrendingResultsBody page={page} />
    </section>
  )
}

function TrendingPageColumns({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  return (
    <div className="pt-8 xl:grid xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start xl:gap-6">
      <TrendingDesktopFilters page={page} />
      <TrendingResultsSection page={page} />
    </div>
  )
}

function TrendingPageShell({ page }: { page: ReturnType<typeof useTrendingPageController> }) {
  return (
    <div data-accent="amber" className="tr-root relative isolate min-h-screen overflow-x-clip bg-[var(--tr-bg)] text-[var(--tr-fg)] antialiased [color-scheme:dark]">
      <Navbar />
      <div className="tr-bg" aria-hidden="true" />
      <main className="tr-frame relative mx-auto w-full max-w-[1280px] px-4 pb-28 sm:px-[24px] xl:pb-20">
        <Hero committed={page.params.q} language={page.params.language} onCommit={next => page.setParams({ q: next })} onOpenRepo={page.openByName} />
        <div className="border-t border-[var(--tr-line)]" aria-hidden="true" />
        <TrendingPageColumns page={page} />
      </main>
      <BackToTop visible={page.showBackToTop} />
      <DetailsSheet
        fullName={page.params.repo}
        onClose={page.closeDetails}
        rows={page.rows}
        now={page.now}
        isSaved={repo => page.isSaved("repo", repo)}
        onSave={repo => page.toggle("repo", { ...(repo as RepoWithBlurb), savedFrom: "trending" })}
        onNavigate={name => page.setParams({ repo: name })}
      />
      {/* Injected raw (not as React text) so selectors like `>` and quotes survive server rendering. */}
      <style dangerouslySetInnerHTML={{ __html: TR_CSS }} />
    </div>
  )
}

function TrendingPageContent() {
  const page = useTrendingPageController()
  return <TrendingPageShell page={page} />
}


export default function TrendingPage() {
  return (
    <RequireAuth>
      <TrendingPageContent />
    </RequireAuth>
  )
}