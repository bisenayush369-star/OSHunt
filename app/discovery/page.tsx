"use client"

/**
 * Discovery: describe a project in a sentence, see how it was read, and find it on GitHub.
 *
 * The sentence is read by plain rules (components/lib/discovery/prompt.ts: no model, no network). Every part it finds is
 * shown as a chip and any chip can be taken out. The filters, the address bar and /api/discovery/search all work on that
 * same plan, so a part removed in one place is gone from all of them. A repository's panel comes from /api/discovery/detail.
 *
 * Stars, forks, issues and dates are GitHub's. The reliability score is a short checklist worked out from public data, and the
 * panel lists every check. The README sections are text read out of the README, with the heading they came from, and the
 * "Start" steps come from the files in the repository's root. Nothing on this page is invented and nothing on it uses AI.
 *
 * Trending ranks what is gaining stars. Discovery is for finding something you can use, so each result says how it matched,
 * how dependable it looks, and how to start it.
 *
 * The look is the OSHunt design system (neutral-black surfaces, JetBrains Mono, 6px corners) with sky blue as this area's
 * accent. Colour is carried by data: language and tool logos, and four tones that always mean the same thing.
 */

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import type { CSSProperties, Dispatch, KeyboardEvent as ReactKeyboardEvent, ReactNode, SetStateAction } from "react"
import useSWR from "swr"
import {
  ArrowLeftRight,
  ArrowUp,
  Bookmark,
  BookOpen,
  Brain,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Container,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  FlaskConical,
  Film,
  GitFork,
  Gem,
  Globe,
  Layers,
  Monitor,
  Palette,
  Plug,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sprout,
  Star,
  Terminal,
  TriangleAlert,
  User,
  Wrench,
  X,
} from "lucide-react"
import Link from "next/link"
import Navbar from "@/components/ui/Navbar"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { RequireAuth } from "@/components/auth/RequireAuth"
import { useBookmarks } from "@/components/hooks/useBookmarks"
import { TtlCache } from "@/components/lib/discovery/cache"
import { languageColor } from "@/components/lib/discovery/colors"
import { LICENSES, MAX_LANGUAGES, MAX_PROMPT, emptyPlan, isSearchable, parsePrompt, planFromParams, planParts, planToParams, removePart } from "@/components/lib/discovery/prompt"
import type { Plan } from "@/components/lib/discovery/prompt"
import { refineReliabilityScore } from "@/components/lib/discovery/ranking"
import { SORT_LABELS, scoreLabel } from "@/components/types/discovery"
import type { Repo, RepoDetail, SortOption } from "@/components/types/discovery"
import type { Guide } from "@/app/discovery/guide"
import type { ReadmeInsight } from "@/components/lib/readme-insight"
import { BRAND_LOGOS, brandLogo } from "@/components/lib/brand-logos"
import type { BrandLogo } from "@/components/lib/brand-logos"
import { visibleColor } from "@/components/site/brand-color"
import "@/components/site/site.css"

// ─── Types ──────────────────────────────────────────────────────────────────
type Level = 0 | 1
type Tone = "amber" | "sky" | "ok" | "rose"

/** What the address bar holds: the sentence, the topic tile being browsed (the box stays empty then), the plan, and the open repository. */
interface Address {
  text: string
  cat: string
  plan: Plan
  repo: string
}

interface SearchPage {
  items: Repo[]
  total: number
  hasMore: boolean
  page: number
  level: Level
  words: string[]
  q: string
}

interface DetailPayload {
  repo: Repo
  detail: RepoDetail
  readme: ReadmeInsight | null
  guide: Guide | null
  partial: string[]
}

interface Failure {
  message: string
  code?: string
  status?: number
  retryAfter?: number
}

// ─── Constants ──────────────────────────────────────────────────────────────
const PAGE_SIZE = 12
const MAX_PAGE = Math.floor(1000 / PAGE_SIZE) // GitHub's search never goes past the first thousand results
const PROMPT_ID = "discovery-prompt"
const MAX_COMPARE = 3
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/
const DOCS_LANGUAGE = "Docs & data"

/** Sentences the parser reads well. Each one is shown as a button under the box; none of them is a result. */
const EXAMPLES = [
  "self-hosted notion alternative in typescript",
  "rust cli tools with 1k+ stars",
  "good first issues in go, updated this month",
] as const

interface Command {
  command: string
  hint: string
  /** The text it puts in the box, or null for the command that empties it. */
  insert: string | null
}

/** What `/` offers in the box: the qualifiers the reader understands, written the way it reads them. */
const SLASH: readonly Command[] = [
  { command: "/language", hint: "Only this language", insert: "language:" },
  { command: "/license", hint: "Only this license", insert: "license:" },
  { command: "/stars", hint: "At least this many stars", insert: "stars:>" },
  { command: "/updated", hint: "Pushed to within this window", insert: "updated in the last " },
  { command: "/owner", hint: "Change the owner", insert: "owner:" },
  { command: "/clear", hint: "Empty the box", insert: null },
]

/** Each kind of part gets its own syntax colour (classes from site.css), so a sentence reads like highlighted code. */
const PART_TONE: Record<string, string> = {
  keyword: "os-s",
  language: "os-f",
  license: "os-c",
  owner: "os-v",
  stars: "os-v",
  forks: "os-v",
  pushed: "os-ok",
  created: "os-ok",
  archived: "text-[var(--dc-mut)]",
}

interface Tile {
  id: string
  label: string
  icon: typeof Globe
  /** Read like any sentence, but the box stays empty: a topic is browsed, not typed. */
  query: string
}

/** One line icon per topic, matching its name. The first nine are always shown, the rest open under "More topics". */
const TILES: readonly Tile[] = [
  { id: "ai", label: "AI & ML", icon: Sparkles, query: "topic:machine-learning stars:>1000" },
  { id: "frontend", label: "Frontend", icon: Monitor, query: "topic:frontend stars:>1000" },
  { id: "backend", label: "Backend", icon: Cpu, query: "topic:backend stars:>1000" },
  { id: "devops", label: "DevOps", icon: Container, query: "topic:devops stars:>1000" },
  { id: "cli", label: "CLI Tools", icon: Terminal, query: "topic:cli stars:>1000" },
  { id: "jobs", label: "Job Resources", icon: Briefcase, query: "topic:jobs stars:>300" },
  { id: "gems", label: "Hidden Gems", icon: Gem, query: "hidden gems" },
  { id: "beginner", label: "Beginner Friendly", icon: Sprout, query: "good first issues stars:>500" },
  { id: "llm", label: "LLM Models", icon: Brain, query: "topic:llm stars:>1000" },
  { id: "db", label: "Databases", icon: Database, query: "topic:database stars:>1000" },
  { id: "test", label: "Testing", icon: FlaskConical, query: "topic:testing stars:>1000" },
  { id: "api", label: "Free APIs", icon: Plug, query: "topic:public-apis" },
  { id: "mobile", label: "Mobile Dev", icon: Smartphone, query: "topic:mobile stars:>1000" },
  { id: "security", label: "Security", icon: Shield, query: "topic:security stars:>1000" },
  { id: "self", label: "Self-Hosted", icon: Server, query: "topic:self-hosted stars:>1000" },
  { id: "frameworks", label: "Frameworks", icon: Layers, query: "topic:framework stars:>2000" },
  { id: "design", label: "Design Tools", icon: Palette, query: "topic:design-tools stars:>300" },
  { id: "docs", label: "Documentation", icon: BookOpen, query: "topic:documentation stars:>1000" },
  { id: "devtools", label: "Dev Tools", icon: Wrench, query: "topic:developer-tools stars:>1000" },
  { id: "anime", label: "Movies & Anime", icon: Film, query: "topic:anime stars:>300" },
]
const TILES_VISIBLE = 9
const TILE_IDS: ReadonlySet<string> = new Set(TILES.map(t => t.id))
const tileOf = (id: string) => TILES.find(t => t.id === id)
/** What a topic tile searches. Its order is left to the Sort control, which starts at "Best match". */
const tilePlan = (tile: Tile): Plan => parsePrompt(tile.query)

/** The two rows under the topics: each name starts a search for it. Languages read as a sentence, tools as their GitHub topic. */
const language = (name: string, query = `${name.toLowerCase()} projects`) => ({ name, query })
const tool = (name: string, topic: string) => ({ name, query: `topic:${topic}` })
const STRIP_LANGUAGES: ReadonlyArray<{ name: string; query: string }> = [
  language("TypeScript"),
  language("JavaScript"),
  language("Python"),
  language("Rust"),
  language("Go"),
  language("Java"),
  language("C++"),
  language("C#"),
  language("Kotlin"),
  language("Swift"),
  language("Ruby"),
  language("PHP"),
  language("Dart"),
  language("Elixir"),
  language("Scala"),
  language("Lua"),
  language("Haskell"),
  language("Zig"),
  language("C", "language:C"),
  language("Shell", "language:Shell"),
]
const STRIP_TOOLS: ReadonlyArray<{ name: string; query: string }> = [
  tool("React", "react"),
  tool("Next.js", "nextjs"),
  tool("Vue", "vue"),
  tool("Svelte", "svelte"),
  tool("Angular", "angular"),
  tool("Node.js", "nodejs"),
  tool("Django", "django"),
  tool("FastAPI", "fastapi"),
  tool("Flask", "flask"),
  tool("Express", "express"),
  tool("Docker", "docker"),
  tool("Tailwind CSS", "tailwindcss"),
  tool("PostgreSQL", "postgresql"),
  tool("Redis", "redis"),
  tool("MongoDB", "mongodb"),
  tool("Kubernetes", "kubernetes"),
  tool("Terraform", "terraform"),
  tool("PyTorch", "pytorch"),
  tool("TensorFlow", "tensorflow"),
  tool("Astro", "astro"),
  tool("Bun", "bun"),
  tool("Deno", "deno"),
]

/** The Sort control. "Trending" is not offered here: that is what the Trending page is for. */
const SORTS: ReadonlyArray<{ value: SortOption; hint: string; icon: typeof Star }> = [
  { value: "best-match", hint: "GitHub’s own order for the words you gave", icon: Search },
  { value: "stars", hint: "Most starred first", icon: Star },
  { value: "forks", hint: "Most forked first", icon: GitFork },
  { value: "updated", hint: "Most recently updated first", icon: Clock3 },
  { value: "reliable", hint: "Highest reliability score first", icon: Shield },
]

const LANGUAGES: readonly string[] = [
  "TypeScript", "JavaScript", "Python", "Go", "Rust", "Java", "C++", "C#", "PHP", "Ruby", "Swift", "Kotlin", "C", "Dart", "Shell",
  "Scala", "Elixir", "Lua", "Haskell", "Zig", "HTML", "CSS", "Vue", "Svelte", "Jupyter Notebook", "Dockerfile", "Nix", "OCaml",
  "Clojure", "R", "Julia", "Perl", "Objective-C", "PowerShell", "Solidity",
]
const LANGUAGE_SET: ReadonlySet<string> = new Set(LANGUAGES)

const STAR_CHOICES: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: "Any" },
  { value: 100, label: "100+" },
  { value: 1000, label: "1k+" },
  { value: 10000, label: "10k+" },
  { value: 50000, label: "50k+" },
]
const FORK_CHOICES: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: "Any" },
  { value: 50, label: "50+" },
  { value: 500, label: "500+" },
  { value: 5000, label: "5k+" },
]
const PUSHED_CHOICES: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: "Any" },
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "1 year" },
]
const CREATED_CHOICES: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: "Any" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "1 year" },
]
const ARCHIVED_CHOICES: ReadonlyArray<{ value: "hide" | "all" | "only"; label: string }> = [
  { value: "hide", label: "Hide" },
  { value: "all", label: "Include" },
  { value: "only", label: "Only" },
]

const DETAIL_SECTIONS = [
  { key: "overview", label: "Overview" },
  { key: "start", label: "Start" },
  { key: "stack", label: "Stack" },
  { key: "activity", label: "Activity" },
] as const
type SectionKey = (typeof DETAIL_SECTIONS)[number]["key"]
const SECTION_KEYS: readonly SectionKey[] = DETAIL_SECTIONS.map(s => s.key)

const TONE_VAR: Record<Tone, string> = { amber: "var(--dc-amber)", sky: "var(--dc-sky)", ok: "var(--dc-ok)", rose: "var(--dc-rose)" }

// ─── Small helpers ──────────────────────────────────────────────────────────
const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ")
const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties
const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
const groupedNumber = new Intl.NumberFormat("en")
const compact = (n: number) => compactNumber.format(n)
const grouped = (n: number) => groupedNumber.format(Math.round(n))
const plural = (n: number, one: string, many = `${one}s`) => `${grouped(n)} ${n === 1 ? one : many}`
const githubRepoUrl = (fullName: string) => (REPO_PATTERN.test(fullName) ? `https://github.com/${fullName}` : null)
const gitlenseHref = (fullName: string) => `/gitlense?url=${encodeURIComponent(`https://github.com/${fullName}`)}`

function timeAgo(iso: string | null | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN
  if (!Number.isFinite(t)) return "unknown"
  const minutes = Math.max(0, now - t) / 60_000
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${Math.floor(minutes)}m ago`
  const hours = minutes / 60
  if (hours < 24) return `${Math.floor(hours)}h ago`
  const days = hours / 24
  if (days < 30) return `${Math.floor(days)}d ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  return `${Math.floor(days / 365)}y ago`
}

const formatDate = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })
    : "unknown"
}

/** How recently the last push was: the same three words everywhere. */
function activityOf(pushedAt: string | null | undefined, now: number): { label: string; tone: Tone } {
  const t = pushedAt ? Date.parse(pushedAt) : NaN
  if (!Number.isFinite(t)) return { label: "Unknown", tone: "amber" }
  const days = (now - t) / 86_400_000
  if (days <= 30) return { label: "Active", tone: "ok" }
  if (days <= 180) return { label: "Slowing", tone: "amber" }
  return { label: "Quiet", tone: "rose" }
}

const meterColor = (score: number) => (score >= 70 ? "var(--dc-ac)" : score >= 50 ? "var(--dc-amber)" : "var(--dc-rose)")

// Logos. GitHub says "Next.js", topics say "nextjs" and READMEs say "Next": one lookup that ignores case and punctuation.
const logoKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9+#]/g, "")
const LOGO_NAMES = new Map<string, string>(Object.keys(BRAND_LOGOS).map(name => [logoKey(name), name]))
function logoOf(name: string | null | undefined): BrandLogo | null {
  if (!name) return null
  const exact = brandLogo(name)
  if (exact) return exact
  const found = LOGO_NAMES.get(logoKey(name))
  return found ? brandLogo(found) : null
}
const langColor = (name: string | null | undefined) => (name ? visibleColor(logoOf(name)?.color ?? languageColor(name)) : "#4d4d4d")

/** The searched words that appear in the name, description or topics: what the "// matches" line shows. */
function matchedWords(repo: Repo, words: readonly string[]): string[] {
  const hay = `${repo.name} ${repo.description ?? ""} ${repo.topics.join(" ")}`.toLowerCase()
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of words) {
    const word = raw.replace(/^"|"$/g, "")
    if (word && hay.includes(word.toLowerCase()) && !seen.has(word)) {
      out.push(word)
      seen.add(word)
    }
  }
  return out
}

function sortRepos(items: Repo[], sort: SortOption): Repo[] {
  // GitHub has already ordered stars, forks, updated and best match. Only the two scores are worked out here, over what is loaded.
  if (sort === "reliable") return [...items].sort((a, b) => b.reliabilityScore - a.reliabilityScore || b.stars - a.stars)
  if (sort === "trending") return [...items].sort((a, b) => b.trendingScore - a.trendingScore || b.stars - a.stars)
  return items
}

const PLAN_DEFAULT_FILTERS: Partial<Plan> = {
  languages: [],
  license: null,
  org: null,
  minStars: null,
  maxStars: null,
  minForks: null,
  pushedDays: null,
  createdDays: null,
  archived: "hide",
  goodFirst: false,
  helpWanted: false,
  template: false,
}

/** How many filters narrow the search, not counting the words and the default "not archived". */
function filterCount(plan: Plan): number {
  return planParts(plan).filter(p => p.kind !== "keyword" && !(p.kind === "archived" && plan.archived === "hide")).length
}

// ─── Styles ─────────────────────────────────────────────────────────────────
// One block, kept with the page so the screen does not depend on a stylesheet loading first. Every rule is scoped by a dc- class.
const DC_CSS = `
html{scrollbar-color:var(--os-line3,#3d3d42) transparent}
.dc-root[data-accent=sky]{--os-ac:#79c0ff;--os-ac-ink:#04121f;--os-ac-wash:rgba(121,192,255,.09);--os-ac-line:rgba(121,192,255,.38)}
.dc-root{--dc-bg:var(--os-bg,#090909);--dc-s1:var(--os-s1,#0f0f10);--dc-s2:var(--os-s2,#151516);--dc-s3:var(--os-s3,#1d1d20);
  --dc-nav:var(--os-nav,64px);--dc-line:var(--os-line,#1d1d1f);--dc-line2:var(--os-line2,#2a2a2d);--dc-line3:var(--os-line3,#3d3d42);--dc-edge:var(--os-line3,#3d3d42);
  --dc-fg:var(--os-fg,#ededed);--dc-body:var(--os-body,#c8c8cc);--dc-mut:var(--os-mut,#a1a1a8);--dc-dim:#8d8d8d;
  --dc-ac:var(--os-ac,#79c0ff);--dc-ac-ink:var(--os-ac-ink,#04121f);--dc-ac-wash:var(--os-ac-wash,rgba(121,192,255,.09));--dc-ac-line:var(--os-ac-line,rgba(121,192,255,.38));
  --dc-ac-fill:color-mix(in srgb,var(--os-ac,#79c0ff) 16%,transparent);--dc-btn-hi:color-mix(in srgb,var(--os-ac,#79c0ff) 88%,#fff);
  --dc-amber:var(--os-warn,#e3b341);--dc-sky:var(--os-const,#79c0ff);--dc-rose:var(--os-danger,#f85149);--dc-ok:var(--os-ok,#3fb950);
  --dc-rose-line:rgba(248,81,73,.4);--dc-rose-wash:rgba(248,81,73,.07);--dc-rose-fill:rgba(248,81,73,.12);--dc-wash:rgba(255,255,255,.025);--ease:var(--os-ease,cubic-bezier(.23,1,.32,1));
  background:var(--dc-bg);color:var(--dc-fg);font-family:var(--os-mono,ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace);font-feature-settings:"tnum" 0}
/* On a phone: no grey tap flash (buttons get their own pressed state), no double-tap delay, no text selection on controls. */
.dc-root{-webkit-tap-highlight-color:transparent}
.dc-root :where(button,a,[role=button]){touch-action:manipulation}
.dc-root button{-webkit-user-select:none;user-select:none}
.dc-root button:not(.dc-btn):not(.dc-tile):not(:disabled):active{opacity:.75}
.dc-root :where(button:not(:disabled),[role=button],[role=tab],[role=option],[role=radio],[role=checkbox],[role=switch],summary,a[href]){cursor:pointer}
.dc-root :where(.dc-num){font-variant-numeric:tabular-nums}
.dc-root svg.lucide{stroke-width:1.75}
.dc-cmd:focus-visible,.dc-f:focus-visible,.dc-btn:focus-visible,.dc-seg>button:focus-visible,.dc-jump button:focus-visible,.dc-opt:focus-visible,.dc-link:focus-visible,.dc-pick:focus-visible,.dc-toggle:focus-visible,.dc-chip-btn:focus-visible,.dc-tile:focus-visible,.dc-try:focus-visible,.dc-keybtn:focus-visible{outline:2px solid var(--dc-ac);outline-offset:2px}
.dc-scroll{scrollbar-width:thin;scrollbar-color:var(--os-line3,#3d3d42) transparent}
.dc-root ::selection{background:color-mix(in srgb,var(--dc-ac) 30%,transparent);color:#fff}
[data-slot=sheet-overlay]{background:rgba(1,4,9,.72)!important}

/* ── Surfaces ─────────────────────────────────────────────────────────────── */
.dc-panel{background:var(--dc-s1);border:1px solid var(--dc-line);border-radius:6px}
.dc-title{font-size:13.5px;font-weight:600;color:var(--dc-fg)}
.dc-label{font-size:12px;font-weight:500;color:var(--dc-dim)}

/* ── Buttons, chips, controls ─────────────────────────────────────────────── */
.dc-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:36px;padding:0 12px;border-radius:6px;border:1px solid var(--dc-line2);background:var(--dc-s2);color:var(--dc-fg);
  font:600 12.5px/1 var(--os-mono,ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace);white-space:nowrap;transition:background-color .15s var(--ease),border-color .15s var(--ease),color .15s var(--ease),transform .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-btn:hover{background:var(--dc-s3);border-color:var(--dc-line3)}}
.dc-btn:active{transform:translateY(1px) scale(.98)}
.dc-btn:disabled,.dc-btn[aria-disabled=true]{opacity:.5;cursor:not-allowed;pointer-events:none}
a.dc-btn{text-decoration:none}
.dc-btn svg{width:16px;height:16px;flex:none}
@media (min-width:1280px){.dc-xl-hide{display:none!important}}
.dc-btn--primary{background:var(--dc-ac);border-color:var(--dc-ac);color:var(--dc-ac-ink)}
@media (hover:hover) and (pointer:fine){.dc-btn--primary:hover{background:var(--dc-btn-hi);border-color:var(--dc-btn-hi)}}
.dc-btn--more{height:44px;min-width:220px;padding:0 24px;font-size:13px}
.dc-btn--ghost{background:transparent;border-color:transparent;color:var(--dc-mut)}
@media (hover:hover) and (pointer:fine){.dc-btn--ghost:hover{background:var(--dc-s2);border-color:transparent;color:var(--dc-fg)}}
.dc-btn--sm{height:32px;padding:0 12px;font-size:12.5px}
.dc-btn--icon{width:36px;padding:0}.dc-btn--icon.dc-btn--sm{width:32px}
.dc-btn--lg{height:40px;padding:0 16px;font-size:13px}
.dc-btn[aria-pressed=true]{background:var(--dc-ac-wash);border-color:var(--dc-ac-line);color:var(--dc-ac)}
@media (max-width:639px){.dc-btn{height:40px}.dc-btn--sm{height:40px}.dc-btn--icon{width:40px}.dc-btn--icon.dc-btn--sm{width:40px}}

.dc-chip{display:inline-flex;align-items:center;gap:8px;height:26px;padding:0 8px;border-radius:4px;border:1px solid var(--dc-line2);background:var(--os-inset,#0c0c0d);color:var(--dc-mut);font-size:12px;line-height:1;white-space:nowrap}
.dc-chip--tone{color:var(--c);border-color:color-mix(in srgb,var(--c) 40%,transparent);background:color-mix(in srgb,var(--c) 9%,transparent)}
.dc-chip-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 6px 0 10px;border-radius:4px;border:1px solid var(--dc-line2);background:var(--os-inset,#0c0c0d);color:var(--dc-fg);font-size:12.5px;white-space:nowrap;transition:border-color .15s var(--ease),background-color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-chip-btn:hover{border-color:var(--dc-line3);background:var(--dc-s2)}}
.dc-chip-btn .k{color:var(--dc-dim)}
.dc-chip-btn .k::after{content:":"}
.dc-chip-btn .x{display:grid;place-items:center;width:20px;height:20px;border-radius:4px;color:var(--dc-mut)}
@media (hover:hover) and (pointer:fine){.dc-chip-btn:hover .x{background:var(--dc-s3);color:var(--dc-fg)}}

/* Segmented control, as on Hunt: a bordered track, a tinted slider that moves with transform, the chosen label in the accent. */
.dc-seg{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:3px;border-radius:6px;background:var(--os-inset,#0c0c0d);border:1px solid var(--dc-line2)}
.dc-seg>button{position:relative;z-index:1;height:30px;padding:0 2px;border-radius:4px;font-size:12px;font-weight:500;color:var(--dc-dim);white-space:nowrap;transition:color .2s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-seg>button:hover{color:var(--dc-fg)}}
.dc-seg>button[aria-checked=true]{color:var(--dc-ac)}
.dc-seg>button:disabled{opacity:.45;cursor:not-allowed}
.dc-seg>i{position:absolute;top:3px;bottom:3px;left:3px;width:calc((100% - 6px - (var(--n,2) - 1) * 4px) / var(--n,2));border-radius:4px;background:var(--dc-ac-wash);border:1px solid var(--dc-ac-line);transform:translateX(calc(var(--i,0) * (100% + 4px)));transition:transform .3s var(--ease);pointer-events:none}
.dc-seg[data-none]>i{opacity:0}
@media (max-width:639px){.dc-seg>button{height:40px}}

.dc-opt{overflow-wrap:anywhere;display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:8px 12px;border-radius:6px;border:1px solid var(--dc-line2);background:var(--os-inset,#0c0c0d);text-align:left;transition:border-color .15s var(--ease),background-color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-opt:hover{border-color:var(--dc-line3);background:var(--dc-s2)}}
.dc-opt[aria-checked=true]{border-color:var(--dc-ac-line);background:var(--dc-ac-wash)}
.dc-pick{display:flex;align-items:center;gap:8px;min-height:36px;padding:4px 8px;border-radius:6px;border:1px solid transparent;font-size:12.5px;color:var(--dc-mut);text-align:left;transition:background-color .15s var(--ease),color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-pick:hover{background:var(--dc-s2);color:var(--dc-fg)}}
.dc-pick[aria-checked=true]{background:var(--dc-ac-wash);border-color:var(--dc-ac-line);color:var(--dc-fg)}
.dc-pick:disabled{opacity:.45;cursor:not-allowed}
/* The Hunt toggle: a full-width row with the label on the left and a small square check on the right. */
.dc-toggle{display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;min-height:48px;padding:8px 12px;border-radius:6px;border:1px solid var(--dc-line2);background:var(--os-inset,#0c0c0d);color:var(--dc-mut);text-align:left;transition:border-color .2s var(--ease),background-color .2s var(--ease),color .2s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-toggle:hover{border-color:var(--dc-line3)}}
.dc-toggle[aria-checked=true]{border-color:var(--dc-ac-line);background:var(--dc-ac-wash);color:var(--dc-ac)}
.dc-toggle .box{display:grid;place-items:center;flex:none;width:20px;height:20px;border-radius:4px;background:var(--dc-s3);color:var(--dc-ac-ink);transition:background-color .2s var(--ease)}
.dc-toggle[aria-checked=true] .box{background:var(--dc-ac)}
.dc-toggle .box svg{width:16px;height:16px;stroke-width:2;transform:scale(0);transition:transform .25s var(--ease)}
.dc-toggle[aria-checked=true] .box svg{transform:scale(1)}

.dc-input{width:100%;height:36px;border-radius:6px;border:1px solid var(--dc-line2);background:var(--os-inset,#0c0c0d);color:var(--dc-fg);padding:0 12px 0 32px;font-size:13px;outline:none;transition:border-color .15s var(--ease)}
.dc-input::placeholder{color:var(--dc-dim)}
.dc-input:focus{border-color:var(--dc-ac)}

/* ── Prompt ───────────────────────────────────────────────────────────────── */
/* The prompt is a terminal window (the Signature look of site.css). It lets the slash menu hang below it, so it does not clip. */
.dc-win{overflow:visible}
.dc-win .os-win-bar{border-radius:5px 5px 0 0}
.dc-prompt{position:relative;display:flex;align-items:flex-start;gap:12px;padding:10px 10px 10px 16px;background:var(--os-inset,#0c0c0d);border-bottom:1px solid var(--dc-line2);transition:box-shadow .2s var(--ease)}
.dc-prompt:focus-within{box-shadow:inset 0 0 0 1px var(--dc-ac)}
.dc-sign{flex:none;padding-top:11px;font-size:16px;font-weight:700;line-height:22px;color:var(--dc-ac);user-select:none}
.dc-prompt textarea{flex:1;min-width:0;height:44px;max-height:104px;resize:none;background:transparent;border:0;outline:none;color:var(--dc-fg);font:500 14px/22px var(--os-mono,ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace);padding:11px 0;overflow-y:auto;caret-color:var(--dc-ac)}
.dc-prompt textarea::placeholder{color:var(--dc-dim)}
.dc-actions{display:flex;flex:none;align-items:center;gap:4px}
.dc-go{height:40px;padding:0 16px;font-size:13px}
@media (max-width:639px){.dc-go{width:40px;padding:0}.dc-go span{display:none}}
.dc-win .os-win-bar b{color:var(--dc-ac)}
.dc-hints{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding:8px 12px;font-size:12px;color:var(--dc-dim)}
.dc-keybtn{display:inline-flex;align-items:center;gap:8px;height:28px;padding:0 8px 0 4px;border-radius:4px;border:1px solid transparent;font-size:12px;color:var(--dc-mut);transition:background-color .15s var(--ease),border-color .15s var(--ease),color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-keybtn:hover{background:var(--dc-s2);border-color:var(--dc-line2);color:var(--dc-fg)}}
@media (max-width:639px){.dc-keybtn{height:40px;padding:0 10px 0 6px}}
.dc-try{max-width:100%;padding:5px 9px;border-radius:4px;border:1px solid var(--dc-line2);background:transparent;color:var(--dc-body);font-size:12px;line-height:1.35;text-align:left;transition:border-color .15s var(--ease),background-color .15s var(--ease),color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-try:hover{border-color:var(--dc-line3);background:var(--dc-s1);color:var(--dc-fg)}}
@media (max-width:639px){.dc-try{padding:10px 12px}}
/* A keyboard opens this menu, so it does not animate. */
.dc-menu{position:absolute;z-index:40;left:-1px;right:-1px;top:calc(100% + 1px);max-height:312px;overflow-y:auto;margin:0;padding:4px;list-style:none;background:var(--dc-s2);border:1px solid var(--dc-line3);border-radius:6px;box-shadow:0 24px 48px -16px rgba(0,0,0,.9)}
.dc-menu-item{display:flex;align-items:baseline;justify-content:space-between;gap:16px;min-height:36px;padding:8px 10px;border-radius:4px;cursor:pointer;font-size:13px;line-height:1.3;color:var(--dc-body)}
.dc-menu-item[data-active]{background:var(--dc-ac-wash);color:var(--dc-fg);box-shadow:inset 0 0 0 1px var(--dc-ac-line)}
.dc-menu-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:var(--dc-fg)}
.dc-menu-hint{flex:none;font-size:12px;color:var(--dc-dim)}
.dc-reads{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dc-note{overflow-wrap:anywhere;font-size:12.5px;line-height:1.6;color:var(--dc-mut)}
.dc-note b{font-weight:600;color:var(--dc-fg)}

/* ── Hero: text on the left, prompt on the right; while a search runs it shrinks to the title and the prompt ─────── */
.dc-hero{display:grid;gap:20px;padding:24px 0;grid-template-areas:"head" "prompt" "steps"}
@media (min-width:640px){.dc-hero{padding-top:32px}}
.dc-hero-head{grid-area:head;min-width:0}
.dc-h1{font-size:clamp(24px,2.2vw,30px);line-height:1.2;letter-spacing:-.02em}
.dc-root .dc-hero .os-lede{font-size:13px;line-height:1.65}
.dc-hero-prompt{grid-area:prompt;min-width:0}
.dc-steps{grid-area:steps;display:grid;gap:12px;margin:0;padding:0;list-style:none}
.dc-steps li{display:grid;grid-template-columns:28px minmax(0,1fr);gap:8px;font-size:13px;line-height:1.6;color:var(--dc-mut)}
.dc-steps li>span{font-weight:600;color:var(--dc-ac)}
.dc-steps b{font-weight:600;color:var(--dc-fg)}
.dc-steps kbd{vertical-align:baseline}
@media (min-width:1024px){
  .dc-hero{grid-template-columns:minmax(0,5fr) minmax(0,7fr);column-gap:40px;align-items:start;grid-template-areas:"head prompt" "steps prompt"}
  .dc-hero-prompt{align-self:center}
}
.dc-hero[data-compact]{gap:12px;padding-top:20px;padding-bottom:16px;grid-template-areas:"head" "prompt"}
.dc-hero[data-compact] :is(.dc-steps,.os-lede){display:none}
.dc-hero[data-compact] h1{max-width:none;margin-top:8px;font-size:clamp(20px,1.8vw,22px)}
.dc-hero[data-compact] h1>span{display:inline}
@media (min-width:1024px){.dc-hero[data-compact]{grid-template-columns:minmax(0,1fr);grid-template-areas:"head" "prompt"}}

/* ── Browse tiles: one line icon per topic, matching its name ──────────────── */
.dc-tiles{display:flex;flex-wrap:wrap;gap:8px}
.dc-tile{display:inline-flex;align-items:center;gap:10px;height:40px;padding:0 14px 0 12px;border-radius:6px;border:1px solid var(--dc-line2);background:var(--dc-s1);color:var(--dc-body);font-size:12.5px;font-weight:500;white-space:nowrap;transition:border-color .15s var(--ease),background-color .15s var(--ease),color .15s var(--ease),transform .15s var(--ease)}
.dc-tile svg.lucide{width:16px;height:16px;flex:none;color:var(--dc-mut);transition:color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-tile:not(:disabled):hover{border-color:var(--dc-line3);background:var(--dc-s2);color:var(--dc-fg)}.dc-tile:not(:disabled):hover svg.lucide{color:var(--dc-fg)}.dc-tile--more:not(:disabled):hover{border-color:transparent;background:transparent}}
.dc-tile:active{transform:scale(.98)}
.dc-tile[aria-pressed=true]{border-color:var(--dc-ac-line);background:var(--dc-ac-wash);color:var(--dc-fg)}
.dc-tile[aria-pressed=true] svg.lucide{color:var(--dc-ac)}
.dc-tile:disabled{opacity:.5;cursor:default}
.dc-tile--more{gap:6px;padding:0 10px;border-color:transparent;background:transparent;color:var(--dc-mut)}
.dc-tile--more svg.lucide{transition:transform .2s var(--ease)}
.dc-tile--more[aria-expanded=true] svg.lucide{transform:rotate(180deg)}
@media (max-width:639px){.dc-tile{height:44px}}

/* ── Stack strip: two rows that drift in opposite directions ─────────────── */
.dc-strip{position:relative;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 7%,#000 93%,transparent);mask-image:linear-gradient(90deg,transparent,#000 7%,#000 93%,transparent)}
.dc-strip-track{display:flex;width:max-content;gap:10px;margin:0;padding:4px 0;list-style:none;will-change:transform}
.dc-strip-track>li{flex:none}
.dc-strip-item{display:inline-flex;align-items:center;gap:10px;height:40px;padding:0 14px 0 12px;border-radius:6px;border:1px solid var(--dc-line);background:var(--dc-s1);color:var(--dc-body);font-size:12.5px;font-weight:500;white-space:nowrap;transition:border-color .15s var(--ease),background-color .15s var(--ease),color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-strip-item:hover{border-color:var(--dc-line3);background:var(--dc-s2);color:var(--dc-fg)}}
.dc-strip-item:focus-visible{outline:2px solid var(--dc-ac);outline-offset:-2px}
.dc-strip[data-still]{overflow-x:auto;-webkit-mask-image:none;mask-image:none;scrollbar-width:thin;scrollbar-color:var(--os-line3,#3d3d42) transparent}
@media (max-width:639px){.dc-strip-item{height:44px}}

/* ── Compare: the bar and the table ───────────────────────────────────────── */
.dc-tray{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:40;display:flex;align-items:center;gap:8px;width:min(calc(100vw - 32px),700px);padding:8px 8px 8px 14px;border-radius:6px;border:1px solid var(--dc-line3);background:var(--dc-s1);box-shadow:0 12px 32px rgba(1,4,9,.7);transform:translateX(-50%);animation:dc-tray-in .3s var(--ease) both}
@keyframes dc-tray-in{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
.dc-tray ul{display:flex;flex:1;min-width:0;gap:8px;margin:0;padding:0;list-style:none;overflow:hidden}
.dc-tray li{display:flex;align-items:center;gap:4px;min-width:0;height:32px;padding:0 4px 0 10px;border-radius:4px;border:1px solid var(--dc-line2);background:var(--os-inset,#0c0c0d);font-size:12px}
.dc-tray li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-tray li button{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:4px;color:var(--dc-mut)}
@media (hover:hover) and (pointer:fine){.dc-tray li button:hover{background:var(--dc-s3);color:var(--dc-fg)}}
@media (max-width:639px){.dc-tray ul{display:none}}
.dc-compare{width:100%;min-width:calc(124px + var(--n,3) * 172px);table-layout:fixed;border-collapse:separate;border-spacing:0;font-size:13px}
.dc-compare th,.dc-compare td{padding:12px 14px;border-bottom:1px solid var(--dc-line);text-align:left;vertical-align:top;overflow-wrap:anywhere}
.dc-compare thead th{border-bottom-color:var(--dc-line3);font-weight:500;vertical-align:bottom}
.dc-compare tbody th{position:sticky;left:0;z-index:1;width:124px;background:var(--dc-bg);font-weight:500;color:var(--dc-dim);white-space:nowrap}
.dc-compare td{color:var(--dc-fg)}
.dc-compare td.dc-best{color:var(--dc-ac);font-weight:600;background:var(--dc-ac-wash)}
@media (max-width:639px){.dc-compare{min-width:calc(104px + var(--n,3) * 116px);font-size:12.5px}.dc-compare th,.dc-compare td{padding:10px 8px}.dc-compare tbody th,.dc-compare thead th:first-child{width:104px;white-space:normal;overflow-wrap:normal}}
.dc-logo-letter{display:grid;place-items:center;flex:none;border-radius:4px;background:var(--dc-s3);color:var(--dc-mut);font-weight:700;line-height:1}

/* ── Animation ────────────────────────────────────────────────────────────── */
@keyframes dc-rise{from{opacity:0;transform:translateY(8px)}}
@keyframes dc-fade{from{opacity:0}}
@keyframes dc-wipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes dc-sweep{from{transform:scaleX(0)}}
@keyframes dc-shimmer{to{transform:translateX(100%)}}
@keyframes dc-flash{0%{background-color:color-mix(in srgb,var(--dc-ac) 16%,transparent)}100%{background-color:transparent}}
@keyframes dc-spin{to{transform:rotate(360deg)}}
.dc-spin{animation:dc-spin .8s linear infinite}
.dc-rise{animation:dc-rise .4s var(--ease) calc(min(var(--i,0),6) * 40ms) backwards}
.dc-fade{animation:dc-fade .3s var(--ease) both}
.dc-wipe{animation:dc-wipe 1.1s var(--ease) .1s backwards}
.dc-skel{position:relative;overflow:hidden;background:rgba(255,255,255,.05);border-radius:4px}
.dc-skel::after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,rgba(255,255,255,.05),transparent);animation:dc-shimmer 1.4s infinite}

/* ── Cards ──────────────────────────────────────────────────────────────────
   Flat surface, hairline border: on a real pointer only the border and the surface change. */
.dc-card{position:relative;min-width:0;display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:6px;background:var(--dc-s1);border:1px solid var(--dc-line);cursor:pointer;
  transition:border-color .2s var(--ease),background-color .2s var(--ease),opacity .2s var(--ease),box-shadow .2s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-card:hover{border-color:var(--dc-line3);background:var(--dc-s2)}}
.dc-card[data-hot]{border-color:var(--dc-line3);background:var(--dc-s2)}
.dc-card[data-flash]{animation:dc-flash 1.3s var(--ease) both}
.dc-grid[aria-busy=true] .dc-card{opacity:.5}
.dc-clamp2{display:-webkit-box;overflow-wrap:anywhere;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dc-clamp3{display:-webkit-box;overflow-wrap:anywhere;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dc-meter{position:relative;height:4px;border-radius:2px;background:var(--dc-line2);overflow:hidden}
.dc-meter>i{position:absolute;inset:0;border-radius:2px;background:var(--c,var(--dc-ac));transform-origin:left center;transform:scaleX(var(--w,0));animation:dc-sweep .8s var(--ease) calc(min(var(--i,0),6) * 40ms + 160ms) backwards}
.dc-meter--lg{height:8px;border-radius:4px}.dc-meter--lg>i{border-radius:4px}
.dc-card[data-picked]{border-color:var(--dc-ac-line);background:var(--dc-ac-wash)}
.dc-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0}
.dc-stats dt{font-size:12px;color:var(--dc-dim)}
.dc-stats dd{display:flex;align-items:center;gap:6px;min-width:0;margin:4px 0 0;font-size:14px;font-weight:600;color:var(--dc-fg);overflow-wrap:anywhere}
.dc-stats .dc-act{margin-top:3px;font-size:12px;font-weight:500}
.dc-star{width:15px;height:15px;flex:none;fill:var(--dc-amber);color:var(--dc-amber);stroke-width:1.5}
.dc-act{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:500}
.dc-act i{display:block;flex:none;width:6px;height:6px;border-radius:1px;background:currentColor}
.dc-count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:4px;border:1px solid var(--dc-ac-line);background:var(--dc-ac-wash);color:var(--dc-ac);font-size:11px;font-weight:600;line-height:1}
.dc-tag{max-width:100%;display:inline-flex;align-items:center;min-height:22px;padding:1px 7px;border-radius:4px;border:1px solid var(--dc-line);background:var(--os-inset,#0c0c0d);color:var(--dc-mut);font-size:12px;overflow-wrap:anywhere}
.dc-tag--fw{color:var(--dc-sky);border-color:color-mix(in srgb,var(--dc-sky) 28%,transparent)}
.dc-matches{font-size:12px;line-height:1.5;color:var(--dc-dim)}
.dc-matches::before{content:"// ";color:var(--dc-line3)}
.dc-matches b{font-weight:600;color:var(--dc-ac)}

/* ── Details panel ─────────────────────────────────────────────────────────── */
.dc-jump{position:sticky;top:0;z-index:4;display:flex;gap:4px;overflow-x:auto;padding:0 20px;background:var(--dc-bg);border-bottom:1px solid var(--dc-line);scrollbar-width:none}
.dc-jump::-webkit-scrollbar{display:none}
.dc-jump button{position:relative;flex:none;height:44px;padding:0 12px;font-size:12.5px;font-weight:500;color:var(--dc-mut);transition:color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-jump button:hover{color:var(--dc-fg)}}
.dc-jump button[aria-current=true]{color:var(--dc-fg)}
.dc-jump button::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;background:var(--dc-ac);transform:scaleX(0);transition:transform .3s var(--ease)}
.dc-jump button[aria-current=true]::after{transform:scaleX(1)}
@media (max-width:639px){.dc-jump{padding:0 4px}}
.dc-sec{scroll-margin-top:56px}
.dc-sl{margin-right:.7ch;color:var(--dc-dim);opacity:.75}
.dc-source{margin:10px 0 0;font-size:12px;line-height:1.5;color:var(--dc-dim)}
.dc-stack-bar{display:flex;gap:2px;height:8px;border-radius:4px;overflow:hidden;background:var(--dc-line2)}
.dc-stack-bar>i{display:block;flex-basis:0;min-width:3px}
.dc-prose{overflow-wrap:anywhere;font-size:13.5px;line-height:1.7;color:var(--dc-body)}
.dc-cmd{position:relative;display:block;overflow-x:auto;padding:12px 48px 12px 12px;border-radius:6px;background:var(--os-inset,#0c0c0d);border:1px solid var(--dc-line);font:12.5px/1.6 var(--os-mono,ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace);color:var(--dc-body);white-space:pre}
.dc-run{margin:0;padding:0;list-style:none}
.dc-run>li{display:grid;grid-template-columns:22px minmax(0,1fr);gap:14px;padding:20px 0;border-top:1px solid var(--dc-line)}
.dc-run>li:first-child{border-top:0;padding-top:6px}
.dc-run>li[data-done] h3{color:var(--dc-dim)}
.dc-tick{appearance:none;-webkit-appearance:none;position:relative;display:grid;place-items:center;margin:1px 0 0;width:24px;height:24px;border-radius:4px;border:1px solid var(--dc-line3);background:var(--os-inset,#0c0c0d);cursor:pointer;transition:background-color .15s var(--ease),border-color .15s var(--ease)}
.dc-tick::before{content:"";position:absolute;inset:-11px}
.dc-tick:checked{background:var(--dc-ac);border-color:var(--dc-ac)}
.dc-tick:checked::after{content:"";width:10px;height:5px;border-left:2px solid var(--os-bg,#090909);border-bottom:2px solid var(--os-bg,#090909);transform:translateY(-1px) rotate(-45deg)}
.dc-tick:focus-visible{outline:2px solid var(--dc-ac);outline-offset:2px}
.dc-bar{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;height:4px}
.dc-bar>i{border-radius:2px;background:var(--dc-line2);transition:background-color .2s var(--ease)}
.dc-bar>i[data-on]{background:var(--dc-ac)}
.dc-link{padding-block:8px;margin-block:-8px;color:var(--dc-fg);text-decoration:underline;text-decoration-color:var(--dc-line3);text-underline-offset:3px;transition:text-decoration-color .15s var(--ease)}
@media (hover:hover) and (pointer:fine){.dc-link:hover{text-decoration-color:var(--dc-ac)}}
.dc-mono{font-family:var(--os-mono,ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace)}
/* No single word alone on the last line of a paragraph or a heading. */
.dc-root :is(p,li,dd){text-wrap:pretty}
.dc-root :is(h1,h2,h3){text-wrap:balance}

@media (pointer:coarse){.dc-root :is(input,textarea,select),.dc-input,.dc-prompt textarea{font-size:16px}}

/* ── Compact desktop scale ────────────────────────────────────────────────────
   Closer to framer.com: 32px controls, 13px text, spacing utilities at 80%. Only for a mouse or trackpad at 640px and
   up, so phones and tablets keep the bigger touch targets above. To make everything bigger or smaller, edit this block. */
@media (min-width:640px) and (pointer:fine){
  .dc-root{--spacing:.2rem}
  .dc-root :is(.os-nav,.os-nav-sheet,.os-pal){--spacing:.25rem}
  .dc-btn{height:32px;font-size:12.5px;gap:6px}
  .dc-btn svg{width:14px;height:14px}
  .dc-btn--sm{height:28px;font-size:12px}
  .dc-btn--icon{width:32px}.dc-btn--icon.dc-btn--sm{width:28px}
  .dc-btn--more{height:36px;min-width:180px}
  .dc-btn--lg{height:36px}
  .dc-go{height:34px;padding:0 14px;font-size:12.5px}
  .dc-actions{margin-top:5px}
  .dc-chip{height:22px;font-size:11.5px}
  .dc-chip-btn{height:26px;font-size:12px}
  .dc-seg>button{height:26px;padding:0;font-size:11px;letter-spacing:-.02em}
  .dc-opt{min-height:38px;padding:6px 10px}
  .dc-pick{min-height:30px;font-size:12px}
  .dc-toggle{min-height:40px;padding:6px 10px}
  .dc-toggle .box{width:18px;height:18px}
  .dc-input{height:32px;font-size:12.5px}
  .dc-prompt textarea{font-size:13px}
  .dc-sign{font-size:14px}
  .dc-keybtn{height:26px}
  .dc-try{padding:4px 8px;font-size:11.5px}
  .dc-menu-item{min-height:32px;padding-block:6px;font-size:12.5px}
  .dc-tile{height:32px;gap:8px;padding:0 12px 0 10px;font-size:12px}
  .dc-tile svg.lucide{width:14px;height:14px}
  .dc-tile--more{padding:0 10px}
  .dc-strip-item{height:32px;gap:8px;padding:0 12px 0 10px;font-size:12px}
  .dc-tray li{height:28px}.dc-tray li button{width:22px;height:22px}
  .dc-compare{font-size:12.5px}.dc-compare th,.dc-compare td{padding:10px 12px}
  .dc-card{padding:14px;gap:10px}
  .dc-jump button{height:38px;font-size:12px}
  .dc-prose{font-size:13px}
  .dc-run>li{gap:12px;padding-block:16px}.dc-run>li:first-child{padding-top:4px}
  .dc-tick{width:20px;height:20px}
  .dc-stats dd{font-size:13px}
  .dc-steps{gap:8px}
}

@media (prefers-reduced-motion:reduce){
  .dc-root *,.dc-root *::before,.dc-root *::after{animation:none!important;transition:none!important}
  .dc-skel::after{display:none}
  .dc-sheet,.dc-sheet *{animation:none!important;transition:none!important}
  /* Not scoped to .dc-root: the spinner also turns inside the portal. */
  .dc-spin{animation:dc-spin 3s linear infinite!important}
}
`


// ─── Hooks ──────────────────────────────────────────────────────────────────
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

// Arrow keys, Home and End move between the buttons marked data-roving inside the element that handles the event.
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
// The sentence, its plan and the open repository live in the address, so a link shares exactly what you see and a reload
// keeps it. The address is the single source of truth: reading goes through useSyncExternalStore (the server snapshot is
// "nothing searched", so hydration matches) and writing goes through the history API. A link from the landing page carries
// only `p`, the sentence, and it is read here; every other parameter is the plan, checked by the same code the server uses.
const URL_EVENT = "discovery:url"
// True while the open repository was put in the address with pushState, so closing it can go back instead of adding another entry.
let pushedForRepo = false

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

function parseAddress(search: string): Address {
  const sp = new URLSearchParams(search)
  const text = (sp.get("p") ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT)
  // A topic is browsed with the box empty, so a sentence and a topic never share an address.
  const catId = sp.get("cat") ?? ""
  const tile = text === "" && TILE_IDS.has(catId) ? tileOf(catId) : undefined
  const fromParams = planFromParams(sp)
  // The plan in the address wins (it may have a chip taken out). Without one, a topic reads its own words and a sentence is
  // read again, unless every part of it was taken out (`empty`): then the text stays in the box and nothing is searched.
  const plan = isSearchable(fromParams) ? fromParams : tile ? tilePlan(tile) : text && sp.get("empty") !== "1" ? parsePrompt(text) : fromParams
  const repo = sp.get("repo") ?? ""
  return { text, cat: tile ? tile.id : "", plan, repo: REPO_PATTERN.test(repo) ? repo : "" }
}

function addressToSearch(a: Address): string {
  const p = new URLSearchParams()
  if (a.text) p.set("p", a.text)
  else if (a.cat) p.set("cat", a.cat)
  if (isSearchable(a.plan)) for (const [key, value] of planToParams(a.plan)) p.append(key, value)
  else if (a.text) p.set("empty", "1")
  if (a.repo) p.set("repo", a.repo)
  const s = p.toString()
  return s ? `?${s}` : ""
}

function useAddress() {
  const search = useSyncExternalStore(subscribeUrl, readSearch, readSearchOnServer)
  const address = useMemo(() => parseAddress(search), [search])
  const write = useCallback((patch: Partial<Address>, mode: "push" | "replace" = "replace") => {
    const next = { ...parseAddress(window.location.search), ...patch }
    const url = `${window.location.pathname}${addressToSearch(next)}`
    if (mode === "push") window.history.pushState(null, "", url)
    else window.history.replaceState(null, "", url)
    window.dispatchEvent(new Event(URL_EVENT))
  }, [])
  return [address, write] as const
}

// ─── Talking to the routes ──────────────────────────────────────────────────
// A failed request, with what the page needs to explain it: the server's readable message, its machine code
// (needs_github_connect) and, for a rate limit, how many seconds GitHub asked us to wait.
class ApiError extends Error implements Failure {
  code?: string
  status?: number
  retryAfter?: number
  constructor(message: string, extra: { code?: string; status?: number; retryAfter?: number } = {}) {
    super(message)
    this.name = "ApiError"
    this.code = extra.code
    this.status = extra.status
    this.retryAfter = extra.retryAfter
  }
}

async function getJson<T>(url: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new ApiError("Can’t reach the server. Check your connection and try again.")
  }
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) {
    const body = (data ?? {}) as { error?: unknown; code?: unknown }
    const said = typeof body.error === "string" ? body.error : ""
    // The usage check answers with a short code. A visitor is shown a sentence instead.
    const used = res.status === 403 && (body.code === "quota_exhausted" || said === "github_quota_exhausted")
    throw new ApiError(used ? "You have used your GitHub allowance for now. It renews every 24 hours." : said || "Something went wrong. Please try again.", {
      code: used ? "quota_exhausted" : typeof body.code === "string" ? body.code : undefined,
      status: res.status,
      retryAfter: Number.parseInt(res.headers.get("retry-after") ?? "", 10) || undefined,
    })
  }
  return data as T
}

const asFailure = (err: unknown, plain: string): Failure => (err instanceof ApiError ? err : { message: plain })

// ─── The results ────────────────────────────────────────────────────────────
interface SearchWire {
  items?: unknown
  total?: unknown
  hasMore?: unknown
  page?: unknown
  level?: unknown
  words?: unknown
  q?: unknown
}

function readPage(data: SearchWire, page: number): SearchPage {
  return {
    items: Array.isArray(data.items) ? (data.items as Repo[]).filter(r => r && typeof r.fullName === "string") : [],
    total: typeof data.total === "number" ? data.total : 0,
    hasMore: data.hasMore === true && page < MAX_PAGE,
    page,
    level: data.level === 1 ? 1 : 0,
    words: Array.isArray(data.words) ? data.words.filter((w): w is string => typeof w === "string") : [],
    q: typeof data.q === "string" ? data.q : "",
  }
}

const searchCache = new TtlCache<SearchPage>(5 * 60 * 1000)
const searchUrl = (params: string, page: number, level?: Level) => `/api/discovery/search?${params}&page=${page}${level === undefined ? "" : `&level=${level}`}`

type SearchState = SearchPage & { key: string }
type MoreState = { loading: boolean; error: Failure | null }
const NO_SEARCH: SearchState = { key: "", items: [], total: 0, page: 0, hasMore: false, level: 0, words: [], q: "" }
const NO_ITEMS: Repo[] = []
const NO_WORDS: string[] = []
const NO_MORE: MoreState = { loading: false, error: null }

/** Debounce a query change, then let SWR own the first-page request and its cache. */
function useDebouncedSearchPage(
  params: string,
  enabled: boolean,
  nonce: number,
  requestRef: { current: number },
  setMore: Dispatch<SetStateAction<MoreState>>
) {
  const [readyParams, setReadyParams] = useState("")

  useEffect(() => {
    if (!enabled || !params) {
      setReadyParams("")
      return
    }

    const cached = searchCache.get(params)
    const id = window.setTimeout(() => {
      requestRef.current += 1
      setMore(NO_MORE)
      setReadyParams(params)
    }, cached ? 0 : 120)

    return () => {
      window.clearTimeout(id)
      requestRef.current += 1
    }
  }, [enabled, params, nonce, requestRef, setMore])

  const requestKey = enabled && params && readyParams === params
    ? `${searchUrl(params, 1)}&refresh=${nonce}`
    : null
  const result = useSWR<SearchPage>(
    requestKey,
    async () => {
      const cached = searchCache.get(params)
      if (cached) return cached
      const page = readPage(await getJson<SearchWire>(searchUrl(params, 1)), 1)
      searchCache.set(params, page)
      return page
    },
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }
  )

  const resetReadyParams = useCallback(() => setReadyParams(""), [])
  return { data: result.data, error: result.error, resetReadyParams }
}

/** Keep the resolved first-page object stable so callbacks do not change on every render. */
function useResolvedSearchState(loadedState: SearchState, data: SearchPage | undefined, params: string) {
  return useMemo<SearchState>(() => {
    if (loadedState.key === params) return loadedState
    if (data) return { key: params, ...data }
    return NO_SEARCH
  }, [loadedState, data, params])
}

/** Own pagination separately from the first-page request and its debounce. */
function useSearchLoadMore(
  state: SearchState,
  moreLoading: boolean,
  requestRef: { current: number },
  setMore: Dispatch<SetStateAction<MoreState>>,
  setLoadedState: Dispatch<SetStateAction<SearchState>>
) {
  return useCallback(() => {
    if (!state.key || !state.hasMore || moreLoading) return

    const requestId = ++requestRef.current
    const { key, page, level } = state
    setMore({ loading: true, error: null })
    getJson<SearchWire>(searchUrl(key, page + 1, level))
      .then(data => {
        if (requestId !== requestRef.current) return
        const next = readPage(data, page + 1)
        setMore(NO_MORE)
        setLoadedState(prev => {
          const current = prev.key === key ? prev : state
          if (current.key !== key) return prev
          // GitHub can return the same repository on two pages when ranks shift between requests.
          const seen = new Set(current.items.map(r => r.fullName.toLowerCase()))
          return {
            ...current,
            items: [...current.items, ...next.items.filter(r => !seen.has(r.fullName.toLowerCase()))],
            total: next.total || current.total,
            page: next.page,
            hasMore: next.hasMore,
          }
        })
      })
      .catch(err => {
        if (requestId !== requestRef.current) return
        setMore({ loading: false, error: asFailure(err, "Couldn’t load more repositories.") })
      })
  }, [state, moreLoading, requestRef, setMore, setLoadedState])
}

function usePersistSearchPages(state: SearchState) {
  useEffect(() => {
    if (state.key && state.page > 1) {
      searchCache.set(state.key, {
        items: state.items,
        total: state.total,
        hasMore: state.hasMore,
        page: state.page,
        level: state.level,
        words: state.words,
        q: state.q,
      })
    }
  }, [state])
}

function buildSearchResult(
  state: SearchState,
  params: string,
  enabled: boolean,
  more: MoreState,
  requestError: unknown,
  loadMore: () => void,
  reload: () => void
) {
  const current = state.key === params
  const error = requestError ? asFailure(requestError, "Failed to load repositories.") : null

  return {
    items: current ? state.items : NO_ITEMS,
    total: current ? state.total : 0,
    hasMore: current ? state.hasMore : false,
    level: current ? state.level : (0 as Level),
    words: current ? state.words : NO_WORDS,
    q: current ? state.q : "",
    loading: enabled && params !== "" && !current && !error,
    loadingMore: more.loading,
    moreError: more.error,
    error,
    loadMore,
    reload,
  }
}

/**
 * `params` is the plan as request parameters ("" when nothing is searched). The first page asks the server to choose the
 * level (a wider try when nothing matched every word); later pages keep the level the first page used.
 */
function useSearch(params: string, enabled: boolean) {
  const [loadedState, setLoadedState] = useState<SearchState>(NO_SEARCH)
  const [more, setMore] = useState<MoreState>(NO_MORE)
  const [nonce, setNonce] = useState(0)
  const requestRef = useRef(0)

  const { data, error: requestError, resetReadyParams } = useDebouncedSearchPage(params, enabled, nonce, requestRef, setMore)
  const state = useResolvedSearchState(loadedState, data, params)
  const loadMore = useSearchLoadMore(state, more.loading, requestRef, setMore, setLoadedState)
  usePersistSearchPages(state)

  const reload = useCallback(() => {
    requestRef.current += 1
    searchCache.clear()
    setLoadedState(NO_SEARCH)
    resetReadyParams()
    setNonce(n => n + 1)
  }, [resetReadyParams])

  return buildSearchResult(state, params, enabled, more, requestError, loadMore, reload)
}

// ─── A repository's panel ───────────────────────────────────────────────────
const detailCache = new TtlCache<DetailPayload>(10 * 60 * 1000)

function useDetail(fullName: string) {
  const [nonce, setNonce] = useState(0)
  const cacheKey = fullName.toLowerCase()
  const requestKey = fullName ? `${cacheKey}:${nonce}` : null
  const { data, error: requestError } = useSWR<DetailPayload>(
    requestKey,
    async () => {
      const cached = detailCache.get(cacheKey)
      if (cached) return cached
      const result = await getJson<Partial<DetailPayload>>(`/api/discovery/detail?repo=${encodeURIComponent(fullName)}`)
      if (!result.repo || typeof result.repo.fullName !== "string" || !result.detail) {
        throw new ApiError("GitHub sent a response we couldn’t read. Please try again.")
      }
      const payload: DetailPayload = {
        repo: result.repo,
        detail: result.detail,
        readme: result.readme ?? null,
        guide: result.guide ?? null,
        partial: Array.isArray(result.partial) ? result.partial : [],
      }
      // A panel with gaps is not kept, so opening it again asks again instead of showing the same gaps.
      if (payload.partial.length === 0) detailCache.set(cacheKey, payload)
      return payload
    },
    { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateOnMount: true, shouldRetryOnError: false }
  )

  const reload = useCallback(() => {
    detailCache.clear()
    setNonce(n => n + 1)
  }, [])
  const error = requestError ? asFailure(requestError, "Failed to load this repository.") : null
  return {
    data: data ?? null,
    error,
    loading: fullName !== "" && !data && !error,
    reload,
  }
}

// ─── Progress through the "Start" steps ─────────────────────────────────────
// The ticks, and the way of starting they belong to, are kept in this browser only. The ticks use the key the Bookmarks
// page reads (see guide-progress.ts), so a saved repository can show how far along you are.
const doneKey = (fullName: string) => `oshunt:done:${fullName.toLowerCase()}:run`
const wayKey = (fullName: string) => `oshunt:way:${fullName.toLowerCase()}`

function readDone(key: string): number[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]")
    return Array.isArray(raw) ? [...new Set(raw.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 100))].sort((a, b) => a - b) : []
  } catch {
    return []
  }
}

function useRunProgress(fullName: string) {
  const key = doneKey(fullName)
  const [state, setState] = useState<{ key: string; way: string; done: number[] }>({ key: "", way: "", done: [] })
  // Read after mount: the server knows nothing about this browser.
  useEffect(() => {
    const id = window.setTimeout(() => {
      let way = ""
      try {
        way = window.localStorage.getItem(wayKey(fullName)) ?? ""
      } catch {
        way = ""
      }
      setState({ key, way, done: readDone(key) })
    }, 0)
    return () => window.clearTimeout(id)
  }, [key, fullName])

  const ready = state.key === key
  const save = (way: string, done: number[]) => {
    setState({ key, way, done })
    try {
      window.localStorage.setItem(wayKey(fullName), way)
      if (done.length === 0) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, JSON.stringify(done))
    } catch {
      // Storage can be unavailable (private browsing); the ticks then last until the panel closes.
    }
  }
  const way = ready ? state.way : ""
  const done = ready ? state.done : NO_TICKS
  return {
    way,
    done,
    // Another way of starting is another list of steps, so its ticks start empty.
    pick: (id: string) => save(id, []),
    toggle: (index: number) => save(way, done.includes(index) ? done.filter(i => i !== index) : [...done, index].sort((a, b) => a - b)),
    reset: () => save(way, []),
  }
}
const NO_TICKS: number[] = []


// ─── Small pieces ───────────────────────────────────────────────────────────
function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" className={cx("dc-spin shrink-0", className)}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".22" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

function Skel({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden="true" className={cx("dc-skel", className)} style={style} />
}

/** A language or tool in its own logo and brand colour. GitHub reports no language for a repository with no code, and that gets a document tile. */
function LangLogo({ name, size = 16 }: { name: string | null | undefined; size?: number }) {
  if (!name) {
    return (
      <span aria-hidden="true" className="dc-logo-letter" style={{ width: size, height: size }}>
        <FileText style={{ width: size * 0.62, height: size * 0.62 }} />
      </span>
    )
  }
  const logo = logoOf(name)
  if (!logo) {
    return (
      <span aria-hidden="true" className="dc-logo-letter" style={{ width: size, height: size, fontSize: Math.max(8, size * 0.5) }}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  return (
    <svg viewBox={`0 0 ${logo.vb} ${logo.vb}`} width={size} height={size} fill={visibleColor(logo.color)} aria-hidden="true" focusable="false" className="shrink-0">
      <path d={logo.d} fillRule={logo.eo ? "evenodd" : undefined} />
    </svg>
  )
}

// `eager` is for avatars in the first screenful, which should not wait for the lazy-load observer.
function Avatar({ src, name, size = 32, eager = false }: { src: string; name: string; size?: number; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  const letter = (name.replace(/[^A-Za-z0-9]/g, "")[0] ?? "?").toUpperCase()
  const trusted = src.startsWith("https://avatars.githubusercontent.com/") || src.startsWith("https://github.com/")
  if (!src || !trusted || failed) {
    return (
      <span aria-hidden="true" className="dc-logo-letter !rounded-[6px]" style={{ width: size, height: size, fontSize: size * 0.42 }}>
        {letter}
      </span>
    )
  }
  // GitHub resizes avatars on request; twice the shown size keeps them sharp on dense screens.
  const sized = `${src}${src.includes("?") ? "&" : "?"}s=${size * 2}`
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={sized} alt="" width={size} height={size} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="shrink-0 rounded-[6px] bg-[var(--dc-s3)] object-cover" style={{ width: size, height: size }} />
  )
}

function CopyButton({ text, label = "Copy", className, ghost = true }: { text: string | (() => string); label?: string; className?: string; ghost?: boolean }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = window.setTimeout(() => setDone(false), 1600)
    return () => window.clearTimeout(id)
  }, [done])
  return (
    <button
      type="button"
      className={cx("dc-btn dc-btn--icon dc-btn--sm", ghost && "dc-btn--ghost", className)}
      aria-label={done ? "Copied" : label}
      title={done ? "Copied" : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(typeof text === "function" ? text() : text)
          setDone(true)
        } catch {
          // The browser blocked clipboard access; the text stays selectable on screen.
        }
      }}
    >
      {done ? <Check className="text-[var(--dc-ac)]" aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">
        {done ? "Copied" : ""}
      </span>
    </button>
  )
}

function ExternalA({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className ?? "dc-link"}>
      {children}
    </a>
  )
}

/** A link from GitHub's data is followed only when it points at github.com. */
const githubUrl = (url: string | null | undefined): string | null => (url && url.startsWith("https://github.com/") ? url : null)

/** A website from a repository's own settings is shown only when it is a plain web address. */
function webUrl(raw: string | null | undefined): { href: string; host: string } | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    return u.protocol === "https:" || u.protocol === "http:" ? { href: u.href, host: u.host.replace(/^www\./, "") } : null
  } catch {
    return null
  }
}

function ErrorBox({ error, onRetry, title, compactMode }: { error: Failure; onRetry?: () => void; title?: string; compactMode?: boolean }) {
  const limited = error.status === 429
  const [left, setLeft] = useState(limited ? (error.retryAfter ?? 0) : 0)
  useEffect(() => {
    if (left <= 0) return
    const id = window.setTimeout(() => setLeft(seconds => seconds - 1), 1000)
    return () => window.clearTimeout(id)
  }, [left])
  const connect = error.code === "needs_github_connect"
  const used = error.code === "quota_exhausted"
  const heading = used ? "Usage limit reached" : (title ?? (connect ? "Connect GitHub to continue" : limited ? "GitHub is limiting requests" : "Couldn’t load this"))
  return (
    <div role="alert" className={cx("rounded-[6px] border border-[var(--dc-rose-line)] bg-[var(--dc-rose-wash)] text-center", compactMode ? "px-5 py-8" : "px-6 py-14")}>
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <span className="grid size-10 place-items-center rounded-[6px] border border-[var(--dc-rose-line)] bg-[var(--dc-rose-fill)] text-[var(--dc-rose)]">
          <TriangleAlert className="size-4" aria-hidden="true" />
        </span>
        <h2 className="text-[14px] font-semibold text-[var(--dc-rose)]">{heading}</h2>
        <p className="text-[13.5px] leading-relaxed text-[var(--dc-fg)]">{error.message}</p>
        {onRetry && !used ? (
          <button type="button" onClick={onRetry} disabled={left > 0} className="dc-btn mt-1">
            <RefreshCw aria-hidden="true" /> {left > 0 ? `Try again in ${left}s` : "Try again"}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="dc-panel px-6 py-14 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <span className="grid size-10 place-items-center rounded-[6px] border border-[var(--dc-line2)] bg-[var(--dc-s2)] text-[var(--dc-mut)]">{icon}</span>
        <h2 className="text-[14px] font-semibold text-[var(--dc-fg)]">{title}</h2>
        {children ? <p className="text-[13.5px] leading-relaxed text-[var(--dc-mut)]">{children}</p> : null}
        {action}
      </div>
    </div>
  )
}

function BackToTop({ visible, raised }: { visible: boolean; raised: boolean }) {
  return (
    <button
      type="button"
      aria-label="Back to top"
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
      className={cx("dc-btn dc-btn--icon fixed right-5 z-30 transition-[opacity,transform,bottom] duration-300", raised ? "bottom-[84px]" : "bottom-5", visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0")}
    >
      <ArrowUp aria-hidden="true" />
    </button>
  )
}

// A segmented control with a sliding highlight (it moves with transform, never width). Arrow keys move focus, Enter or Space
// chooses, because every choice sends a request. `value` may be none of the options (a number typed in the sentence), and then nothing is lit.
function Seg<T extends string | number | null>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  const found = options.findIndex(o => o.value === value)
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={rovingKeyDown} className={cx("dc-seg", className)} data-none={found < 0 ? "" : undefined} style={cssVars({ "--n": options.length, "--i": Math.max(0, found) })}>
      <i aria-hidden="true" />
      {options.map((o, i) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={i === found} tabIndex={i === found || (found < 0 && i === 0) ? 0 : -1} data-roving="" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// A full-width row, the label on the left and a small square check on the right. On, the row takes the accent.
function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="dc-toggle dc-f">
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold leading-tight">{label}</span>
        {hint ? <span className="mt-0.5 block text-[12px] font-normal leading-snug text-[var(--dc-dim)]">{hint}</span> : null}
      </span>
      <span className="box" aria-hidden="true">
        <Check />
      </span>
    </button>
  )
}

// ─── The prompt ─────────────────────────────────────────────────────────────
const normalizeText = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT)
const SLASH_TOKEN = /(?:^|\s)\/([a-z-]*)$/i

type PromptPart = ReturnType<typeof planParts>[number]

function PromptCommandList({
  open,
  menuId,
  items,
  active,
  onPick,
  onActivate,
}: {
  open: boolean
  menuId: string
  items: Command[]
  active: number
  onPick: (item: Command) => void
  onActivate: (index: number) => void
}) {
  if (!open) return null
  return (
    <ul id={menuId} role="listbox" aria-label="Commands" className="dc-menu dc-scroll">
      {items.map((item, i) => (
        <li
          key={item.command}
          id={`${menuId}-${i}`}
          role="option"
          aria-selected={i === active}
          data-active={i === active ? "" : undefined}
          className="dc-menu-item"
          onMouseDown={e => {
            e.preventDefault()
            onPick(item)
          }}
          onMouseEnter={() => onActivate(i)}
        >
          <span className="dc-menu-label">{item.command}</span>
          <span className="dc-menu-hint">{item.hint}</span>
        </li>
      ))}
    </ul>
  )
}

function PromptFormActions({ draft, onClear }: { draft: string; onClear: () => void }) {
  return (
    <div className="dc-actions">
      {draft ? (
        <button type="button" className="dc-btn dc-btn--ghost dc-btn--icon dc-btn--sm" aria-label="Clear" onClick={onClear}>
          <X aria-hidden="true" />
        </button>
      ) : null}
      <button type="submit" className="dc-btn dc-btn--primary dc-go" aria-label="Search">
        <Search aria-hidden="true" />
        <span aria-hidden="true">Search</span>
      </button>
    </div>
  )
}

function PromptReadback({
  showReads,
  edited,
  parts,
  readNote,
  words,
  onTake,
  onReset,
}: {
  showReads: boolean
  edited: boolean
  parts: readonly PromptPart[]
  readNote: boolean
  words: readonly string[]
  onTake: (id: string) => void
  onReset: () => void
}) {
  if (!showReads && !edited) return null
  return (
    <div className="flex flex-col gap-2.5 border-b border-[var(--dc-line)] px-3 pb-3 pt-3">
      <ul className="dc-reads" aria-label="How your sentence was read">
        {showReads ? (
          <>
            <li className="os-eyebrow mr-1" aria-hidden="true">Read as</li>
            {parts.map(part => (
              <li key={part.id}>
                <button type="button" className="dc-chip-btn" aria-label={`Take out ${part.key ? `${part.key}: ` : ""}${part.label}`} onClick={() => onTake(part.id)}>
                  {part.key ? <span className="k">{part.key}</span> : null}
                  <span className={PART_TONE[part.kind] ?? "os-c"}>{part.label}</span>
                  <span className="x" aria-hidden="true"><X className="size-3.5" /></span>
                </button>
              </li>
            ))}
          </>
        ) : null}
        {edited ? (
          <li>
            <button type="button" className="dc-keybtn" onClick={onReset}>
              <RotateCcw className="ml-1 size-3.5" aria-hidden="true" /> Reset to sentence
            </button>
          </li>
        ) : null}
      </ul>
      {readNote ? (
        <p className="dc-note" role="status">
          Nothing matched every word, so this search used <b>{words.join(" ")}</b> and looked in READMEs too.
        </p>
      ) : null}
    </div>
  )
}

function PromptEmptyMessage({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <p className="dc-note border-b border-[var(--dc-line)] px-3 py-3" role="status">
      There is nothing to search for yet. Add a word, a language or a number of stars.
    </p>
  )
}

function PromptHints({ onInsert }: { onInsert: (mark: string, opensMenu: boolean) => void }) {
  return (
    <div className="dc-hints">
      <span className="inline-flex flex-wrap items-center gap-1">
        <button type="button" className="dc-keybtn" aria-label="Show the commands" onClick={() => onInsert("/", true)}>
          <span className="os-kbd" aria-hidden="true">/</span> commands
        </button>
        <button type="button" className="dc-keybtn" aria-label="Add an owner" onClick={() => onInsert("@", false)}>
          <span className="os-kbd" aria-hidden="true">@</span> owner
        </button>
      </span>
      <span className="hidden items-center gap-4 sm:inline-flex">
        <span className="inline-flex items-center gap-2"><span className="os-kbd" aria-hidden="true">Enter</span> search</span>
        <span className="inline-flex items-center gap-2"><span className="os-kbd" aria-hidden="true">Shift Enter</span> new line</span>
      </span>
    </div>
  )
}

function handlePromptKeyDown(
  e: ReactKeyboardEvent<HTMLTextAreaElement>,
  options: {
    menuOpen: boolean
    active: number
    items: Command[]
    pick: (item: Command) => void
    closeMenu: () => void
    submit: () => void
    setMenuIndex: (index: number) => void
  }
) {
  if (e.nativeEvent.isComposing) return
  const { menuOpen, active, items, pick, closeMenu, submit } = options
  if (menuOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
    e.preventDefault()
    const offset = e.key === "ArrowDown" ? 1 : items.length - 1
    // The active item is always within the filtered command list.
    options.setMenuIndex((active + offset) % items.length)
    return
  }
  if (menuOpen && ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab")) {
    e.preventDefault()
    pick(items[active])
    return
  }
  if (menuOpen && e.key === "Escape") {
    e.preventDefault()
    closeMenu()
    return
  }
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault()
    submit()
  }
}

/**
 * The box and the way the sentence was read. The sentence is read as it is typed, but a search starts only on Enter,
 * so every request is one the person chose. `text` and `plan` are what the page is searching now; `version` goes up
 * whenever the page itself writes the text (an example, a stack, Back), so the box follows even when the text is the same.
 */
function PromptBox({
  text,
  version,
  plan,
  level,
  words,
  onCommit,
  onPlan,
  onClear,
}: {
  text: string
  version: number
  plan: Plan
  level: Level
  words: readonly string[]
  onCommit: (next: { text: string; plan: Plan }) => void
  onPlan: (plan: Plan) => void
  onClear: () => void
}) {
  const [draft, setDraft] = useState(text)
  const [synced, setSynced] = useState({ text, version })
  // The address changed from outside (Back, a link, a topic tile, an example): the box follows it.
  if (synced.text !== text || synced.version !== version) {
    setSynced({ text, version })
    setDraft(text)
  }
  const [caret, setCaret] = useState(0)
  const [menuIndex, setMenuIndex] = useState(0)
  const [closedAt, setClosedAt] = useState<number | null>(null)
  const [empty, setEmpty] = useState(false)
  const areaRef = useRef<HTMLTextAreaElement | null>(null)
  const menuId = useId()

  const value = normalizeText(draft)
  const changed = value !== text
  const readPlan = useMemo(() => (changed ? parsePrompt(value) : plan), [changed, value, plan])
  const parts = useMemo(() => planParts(readPlan), [readPlan])
  const showReads = value !== "" && isSearchable(readPlan)
  // The sentence as read, with a chip taken out or a filter changed since: the way back is one button.
  const edited = !changed && text !== "" && JSON.stringify(plan) !== JSON.stringify({ ...parsePrompt(text), sort: plan.sort })

  // The box grows with the sentence, up to four lines, then scrolls.
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(110, Math.max(44, el.scrollHeight))}px`
  }, [draft])

  const slash = useMemo(() => {
    const m = SLASH_TOKEN.exec(draft.slice(0, caret))
    return m ? { query: m[1].toLowerCase(), start: caret - m[1].length - 1 } : null
  }, [draft, caret])
  const items = useMemo(() => (slash ? SLASH.filter(s => s.command.slice(1).startsWith(slash.query)) : []), [slash])
  const menuOpen = slash !== null && items.length > 0 && slash.start !== closedAt
  const active = Math.min(menuIndex, Math.max(0, items.length - 1))

  const focusAt = (pos: number) => {
    window.requestAnimationFrame(() => {
      const el = areaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(pos, pos)
    })
  }

  const clear = () => {
    setDraft("")
    setEmpty(false)
    setClosedAt(null)
    if (text !== "") onClear()
    focusAt(0)
  }

  const pick = (item: Command) => {
    if (!slash) return
    if (item.insert === null) {
      clear()
      return
    }
    const before = draft.slice(0, slash.start)
    const next = `${before}${item.insert}${draft.slice(caret)}`
    const pos = before.length + item.insert.length
    setDraft(next)
    setCaret(pos)
    setMenuIndex(0)
    focusAt(pos)
  }

  const closeMenu = () => {
    if (!slash) return
    // Escape takes the half-typed "/" back out, so it never lingers in the sentence.
    const next = `${draft.slice(0, slash.start)}${draft.slice(caret)}`.replace(/ {2,}/g, " ")
    setDraft(next)
    setCaret(slash.start)
    setClosedAt(slash.start)
    focusAt(slash.start)
  }

  const submit = () => {
    setClosedAt(slash ? slash.start : null)
    if (!changed) return
    if (!value) {
      clear()
      return
    }
    const parsed = parsePrompt(value)
    if (!isSearchable(parsed)) {
      setEmpty(true)
      return
    }
    setEmpty(false)
    onCommit({ text: value, plan: { ...parsed, sort: parsed.sort ?? plan.sort } })
  }

  const take = (id: string) => {
    const base = changed ? parsePrompt(value) : plan
    const next = removePart(base, id)
    // The last part can go too: the sentence stays in the box and the page says there is nothing left to search for.
    if (changed) onCommit({ text: value, plan: { ...next, sort: next.sort ?? plan.sort } })
    else onPlan(next)
  }

  // Puts a character (the "/" of a command, the "@" of an owner) at the caret, with a space before it when it would touch a word.
  const insertAtCaret = (mark: string, opensMenu: boolean) => {
    const el = areaRef.current
    const at = el?.selectionStart ?? draft.length
    const lead = at > 0 && !/\s/.test(draft[at - 1] ?? "") ? " " : ""
    const next = `${draft.slice(0, at)}${lead}${mark}${draft.slice(at)}`
    const pos = at + lead.length + mark.length
    setDraft(next)
    setCaret(pos)
    setClosedAt(null)
    setMenuIndex(0)
    setEmpty(false)
    if (!opensMenu) setClosedAt(-1)
    focusAt(pos)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => handlePromptKeyDown(e, {
    menuOpen,
    active,
    items,
    pick,
    closeMenu,
    submit,
    setMenuIndex,
  })

  const readNote = level === 1 && !changed && words.length > 0
  return (
    <div className="dc-win os-win">
      <div className="os-win-bar">
        <span className="min-w-0 truncate">
          <b>$</b> oshunt discovery
        </span>
        <span className="hidden min-w-0 truncate sm:inline">one sentence in, live GitHub results out</span>
      </div>

      <form
        role="search"
        aria-label="Describe a project"
        className="dc-prompt"
        onSubmit={e => {
          e.preventDefault()
          submit()
        }}
      >
        <span className="dc-sign" aria-hidden="true">
          &gt;
        </span>
        <textarea
          ref={areaRef}
          id={PROMPT_ID}
          name="discovery"
          rows={1}
          value={draft}
          maxLength={MAX_PROMPT}
          placeholder="A self-hosted Notion alternative in TypeScript"
          aria-label="Describe the project you are looking for"
          aria-haspopup="listbox"
          aria-autocomplete="list"
          aria-controls={menuOpen ? menuId : undefined}
          aria-activedescendant={menuOpen ? `${menuId}-${active}` : undefined}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          onChange={e => {
            setDraft(e.target.value)
            setCaret(e.target.selectionStart ?? e.target.value.length)
            setMenuIndex(0)
            setClosedAt(null)
            setEmpty(false)
          }}
          onSelect={e => setCaret(e.currentTarget.selectionStart ?? 0)}
          onKeyDown={onKeyDown}
          onBlur={() => setClosedAt(slash ? slash.start : null)}
        />
        <PromptFormActions draft={draft} onClear={clear} />
        <PromptCommandList
          open={menuOpen}
          menuId={menuId}
          items={items}
          active={active}
          onPick={pick}
          onActivate={setMenuIndex}
        />
      </form>

      <p className="sr-only" role="status" aria-live="polite">
        {menuOpen ? `${items.length} commands. Use the up and down arrows, then Enter.` : ""}
      </p>

      <PromptReadback
        showReads={showReads}
        edited={edited}
        parts={parts}
        readNote={readNote}
        words={words}
        onTake={take}
        onReset={() => onPlan({ ...parsePrompt(text), sort: plan.sort })}
      />
      <PromptEmptyMessage visible={empty} />
      <PromptHints onInsert={insertAtCaret} />
    </div>
  )
}

// The sentences the reader handles well, under the window. They search at once.
function Examples({ onPick }: { onPick: (example: string) => void }) {
  return (
    <div className="mt-3 flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <span className="os-eyebrow mr-1">
        <span className="dc-sl" aria-hidden="true">//</span>try
      </span>
      {EXAMPLES.map(example => (
        <button key={example} type="button" className="dc-try" onClick={() => onPick(example)}>
          {example}
        </button>
      ))}
    </div>
  )
}

// ─── Hero ───────────────────────────────────────────────────────────────────
function Hero({ compact, prompt }: { compact: boolean; prompt: ReactNode }) {
  return (
    <header className="dc-hero" data-compact={compact ? "" : undefined}>
      <div className="dc-hero-head">
        <p className="os-eyebrow m-0">
          <span className="dc-sl" aria-hidden="true">
            //
          </span>
          <span className="text-[var(--dc-ac)]">discovery</span>
        </p>
        <h1 className="os-display dc-h1 mt-3">
          <span className="block">Find a repo by</span>{" "}
          <span className="block">
            <span className="text-[var(--dc-ac)]">describing</span> it.
          </span>
        </h1>
        <p className="os-lede mt-4 max-w-[46ch]">Say what you need the way you would tell a colleague. OSHunt turns the sentence into filters and searches GitHub live.</p>
      </div>
      <div className="dc-hero-prompt">{prompt}</div>
      <ol className="dc-steps">
        <li>
          <span aria-hidden="true">01</span>
          <p className="m-0">
            <b>Describe it.</b> A language, a license, a star count, a date or an owner is picked out of your words.
          </p>
        </li>
        <li>
          <span aria-hidden="true">02</span>
          <p className="m-0">
            <b>Check the chips.</b> Every filter it found shows under the box. Remove one, or press{" "}
            <kbd className="os-kbd" aria-label="slash">
              /
            </kbd>{" "}
            to add one.
          </p>
        </li>
        <li>
          <span aria-hidden="true">03</span>
          <p className="m-0">
            <b>Read the results.</b> The cards come from GitHub right now. Save one, compare up to three, or open it in GitLense.
          </p>
        </li>
      </ol>
    </header>
  )
}

// ─── Topics ─────────────────────────────────────────────────────────────────
function Tiles({ active, onPick }: { active: string; onPick: (tile: Tile) => void }) {
  const [more, setMore] = useState(false)
  // A chosen topic in the hidden rows keeps them open, so the choice is always on screen.
  const activeIndex = TILES.findIndex(t => t.id === active)
  const pinned = activeIndex >= TILES_VISIBLE
  const open = more || pinned
  const shown = open ? TILES : TILES.slice(0, TILES_VISIBLE)
  return (
    <section aria-labelledby="dc-topics" className="pb-10">
      <h2 id="dc-topics" className="os-eyebrow mb-3">
        <span className="dc-sl" aria-hidden="true">//</span>or browse by topic
      </h2>
      <div className="dc-tiles" role="group" aria-label="Topics">
        {shown.map(tile => (
          <button key={tile.id} type="button" className="dc-tile" aria-pressed={active === tile.id} onClick={() => onPick(tile)}>
            <tile.icon aria-hidden="true" />
            {tile.label}
          </button>
        ))}
        <button type="button" className="dc-tile dc-tile--more" aria-expanded={open} disabled={pinned} onClick={() => setMore(!open)}>
          {open ? "Fewer topics" : `${TILES.length - TILES_VISIBLE} more topics`}
          <ChevronDown aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}

// ─── The stack strip ────────────────────────────────────────────────────────
// Two rows of logos drifting in opposite directions. Each name starts a search. The rows slow down when the pointer comes near
// and stop while a button has focus; the speed eases in code, because a CSS animation can only jump between speeds. With
// reduced motion the rows do not move: they are one set of names the person scrolls.
function Marquee({ label, items, seconds, reverse, offset, reduced, onPick }: { label: string; items: ReadonlyArray<{ name: string; query: string }>; seconds: number; reverse: boolean; offset: number; reduced: boolean; onPick: (query: string) => void }) {
  const trackRef = useRef<HTMLUListElement | null>(null)
  const animRef = useRef<Animation | null>(null)
  const frameRef = useRef(0)
  const rateRef = useRef(1)
  const targetRef = useRef(1)

  useEffect(() => {
    const el = trackRef.current
    if (!el || reduced || typeof el.animate !== "function") return
    const anim = el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-50%)" }], { duration: seconds * 1000, iterations: Infinity, direction: reverse ? "reverse" : "normal" })
    anim.currentTime = seconds * 1000 * offset
    animRef.current = anim
    rateRef.current = 1
    targetRef.current = 1
    return () => {
      window.cancelAnimationFrame(frameRef.current)
      anim.cancel()
      animRef.current = null
    }
  }, [reduced, seconds, reverse, offset])

  const ease = useCallback(() => {
    const anim = animRef.current
    if (!anim) return
    const gap = targetRef.current - rateRef.current
    rateRef.current = Math.abs(gap) < 0.01 ? targetRef.current : rateRef.current + gap * 0.1
    anim.playbackRate = rateRef.current
    if (rateRef.current !== targetRef.current) frameRef.current = window.requestAnimationFrame(ease)
  }, [])
  const aim = useCallback(
    (rate: number) => {
      targetRef.current = rate
      window.cancelAnimationFrame(frameRef.current)
      frameRef.current = window.requestAnimationFrame(ease)
    },
    [ease]
  )

  const sets = reduced ? [false] : [false, true]
  return (
    <div className="dc-strip" data-still={reduced ? "" : undefined} onPointerEnter={() => aim(0.15)} onPointerLeave={() => aim(1)} onFocus={() => aim(0)} onBlur={() => aim(1)}>
      <ul ref={trackRef} aria-label={label} className="dc-strip-track">
        {sets.map(copy =>
          items.map(item => (
            <li key={`${copy ? "b" : "a"}-${item.name}`} aria-hidden={copy || undefined}>
              <button type="button" className="dc-strip-item" tabIndex={copy ? -1 : 0} onClick={() => onPick(item.query)}>
                <LangLogo name={item.name} size={18} />
                {item.name}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}

function StackStrip({ onPick }: { onPick: (query: string) => void }) {
  const reduced = useReducedMotion()
  return (
    <section aria-labelledby="dc-stack" className="pb-16">
      <h2 id="dc-stack" className="os-eyebrow mb-3">
        <span className="dc-sl" aria-hidden="true">//</span>search by the stack you already know
      </h2>
      <div className="flex flex-col gap-2">
        <Marquee label="Languages" items={STRIP_LANGUAGES} seconds={80} reverse={false} offset={0} reduced={reduced} onPick={onPick} />
        <Marquee label="Tools and frameworks" items={STRIP_TOOLS} seconds={95} reverse offset={0.37} reduced={reduced} onPick={onPick} />
      </div>
    </section>
  )
}


// ─── Result cards ───────────────────────────────────────────────────────────
interface CardHandlers {
  onOpen: (fullName: string) => void
  onSave: (repo: Repo) => void
  onCompare: (repo: Repo) => void
}

/** Lets a long name wrap after "_", ".", "-" or "/" before it has to break in the middle of a word. */
const softBreaks = (text: string) => (text.match(/[^_./-]*[_./-]|[^_./-]+/g) ?? [text]).map((part, i) => <Fragment key={i}>{i > 0 ? <wbr /> : null}{part}</Fragment>)

function RepoCardHeader({ repo, index, saved, onOpen, onSave }: { repo: Repo; index: number; saved: boolean; onOpen: CardHandlers["onOpen"]; onSave: CardHandlers["onSave"] }) {
  return (
    <div className="flex items-start gap-3">
      <Avatar src={repo.ownerAvatar ?? ""} name={repo.owner} size={40} eager={index < 6} />
      <div className="min-w-0 flex-1">
        <h3 className="m-0 text-[14px] font-normal leading-tight">
          <button type="button" aria-label={`Open details for ${repo.fullName}`} title={repo.fullName} onClick={() => onOpen(repo.fullName)} className="dc-f block w-full text-left">
            <span className="dc-clamp3">
              <span className="inline-block max-w-full truncate align-bottom text-[var(--dc-dim)]">{repo.owner}/</span>
              <wbr />
              <span className="font-semibold text-[var(--dc-fg)]">{softBreaks(repo.name)}</span>
            </span>
          </button>
        </h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--dc-mut)]">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <LangLogo name={repo.language} size={14} />
            <span className="truncate">{repo.language ?? DOCS_LANGUAGE}</span>
          </span>
          {repo.archived ? <span className="text-[var(--dc-amber)]">Archived</span> : null}
        </div>
      </div>
      <button type="button" className="dc-btn dc-btn--ghost dc-btn--icon dc-btn--sm -mr-1 -mt-1 shrink-0" aria-pressed={saved} aria-label={saved ? `Remove ${repo.fullName} from saved` : `Save ${repo.fullName}`} onClick={() => onSave(repo)}>
        <Bookmark className={saved ? "fill-current text-[var(--dc-ac)]" : undefined} aria-hidden="true" />
      </button>
    </div>
  )
}

function RepoCardTopics({ topics, moreTopics }: { topics: string[]; moreTopics: number }) {
  if (topics.length === 0) return null
  return (
    <ul className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label="Topics">
      {topics.map(topic => <li key={topic} className="dc-tag" title={topic}><span className="truncate">{topic}</span></li>)}
      {moreTopics > 0 ? <li className="dc-tag" aria-label={`${moreTopics} more topics`}>+{moreTopics}</li> : null}
    </ul>
  )
}

function RepoCardMatches({ matches }: { matches: string[] }) {
  if (matches.length === 0) return null
  return (
    <p className="dc-matches m-0">
      matches{" "}
      {matches.map((word, index) => <Fragment key={word}>{index > 0 ? ", " : null}<b>{word}</b></Fragment>)}
    </p>
  )
}

function RepoCardStats({ repo, now, activity }: { repo: Repo; now: number; activity: ReturnType<typeof activityOf> }) {
  return (
    <dl className="dc-stats">
      <div>
        <dt>Stars</dt>
        <dd className="dc-num" title={`${grouped(repo.stars)} stars`}><Star className="dc-star" aria-hidden="true" />{compact(repo.stars)}</dd>
      </div>
      <div>
        <dt>Forks</dt>
        <dd className="dc-num" title={`${grouped(repo.forks)} forks`}>{compact(repo.forks)}</dd>
      </div>
      <div>
        <dt>Updated</dt>
        <dd className="dc-num" title={formatDate(repo.updatedAt)}>{timeAgo(repo.updatedAt, now)}</dd>
        <dd className="dc-act" style={{ color: TONE_VAR[activity.tone] }}><i aria-hidden="true" />{activity.label}</dd>
      </div>
    </dl>
  )
}

function RepoCardReliability({ score, index }: { score: number; index: number }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-[12px]">
        <span className="text-[var(--dc-dim)]">Reliability</span>
        <span className="dc-num"><b className="font-semibold text-[var(--dc-fg)]">{score}</b> <span style={{ color: meterColor(score) }}>{scoreLabel(score)}</span></span>
      </div>
      <div className="dc-meter" role="img" aria-label={`Reliability ${score} out of 100, ${scoreLabel(score)}`}>
        <i style={cssVars({ "--w": Math.max(0.02, score / 100), "--c": meterColor(score), "--i": index })} />
      </div>
    </div>
  )
}

function RepoCardActions({ repo, href, comparing, canCompare, onOpen, onCompare }: { repo: Repo; href: string | null; comparing: boolean; canCompare: boolean; onOpen: CardHandlers["onOpen"]; onCompare: CardHandlers["onCompare"] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="dc-btn dc-btn--sm" aria-label={`Details for ${repo.fullName}`} onClick={() => onOpen(repo.fullName)}>Details</button>
      {href ? <a className="dc-btn dc-btn--sm" href={href} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" /> GitHub<span className="sr-only"> (opens in a new tab)</span></a> : null}
      <button type="button" className="dc-btn dc-btn--sm" aria-pressed={comparing} aria-label={`Compare ${repo.fullName}`} disabled={!comparing && !canCompare} title={!comparing && !canCompare ? `Compare up to ${MAX_COMPARE} at a time` : undefined} onClick={() => onCompare(repo)}>
        <ArrowLeftRight aria-hidden="true" /> {comparing ? "Added" : "Compare"}
      </button>
    </div>
  )
}

function RepoCard({
  repo,
  index,
  now,
  words,
  hot,
  flash,
  saved,
  comparing,
  canCompare,
  onOpen,
  onSave,
  onCompare,
}: { repo: Repo; index: number; now: number; words: readonly string[]; hot: boolean; flash: boolean; saved: boolean; comparing: boolean; canCompare: boolean } & CardHandlers) {
  const matches = matchedWords(repo, words)
  const topics = repo.topics.slice(0, 3)
  const moreTopics = repo.topics.length - topics.length
  const score = Math.round(repo.reliabilityScore)
  const activity = activityOf(repo.updatedAt, now)
  const href = githubRepoUrl(repo.fullName)
  return (
    <article className="dc-card dc-rise !cursor-default" style={cssVars({ "--i": index })} data-hot={hot ? "" : undefined} data-flash={flash ? "" : undefined} data-picked={comparing ? "" : undefined}>
      <RepoCardHeader repo={repo} index={index} saved={saved} onOpen={onOpen} onSave={onSave} />
      <p className="dc-clamp3 m-0 text-[13px] leading-[1.6] text-[var(--dc-body)]">{repo.description || "No description"}</p>
      <RepoCardTopics topics={topics} moreTopics={moreTopics} />
      <RepoCardMatches matches={matches} />
      <div className="mt-auto flex flex-col gap-4 pt-1">
        <RepoCardStats repo={repo} now={now} activity={activity} />
        <RepoCardReliability score={score} index={index} />
        <RepoCardActions repo={repo} href={href} comparing={comparing} canCompare={canCompare} onOpen={onOpen} onCompare={onCompare} />
      </div>
    </article>
  )
}

function CardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="dc-card !cursor-default">
          <div className="flex items-center gap-3">
            <Skel className="size-10 !rounded-[6px]" />
            <div className="flex-1 space-y-2">
              <Skel className="h-4 w-3/5" />
              <Skel className="h-3 w-1/4" />
            </div>
          </div>
          <Skel className="h-3 w-full" />
          <Skel className="h-3 w-4/5" />
          <div className="flex gap-1.5">
            <Skel className="h-[22px] w-14" />
            <Skel className="h-[22px] w-10" />
            <Skel className="h-[22px] w-12" />
          </div>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <Skel className="h-9" />
            <Skel className="h-9" />
            <Skel className="h-9" />
          </div>
          <Skel className="h-1 w-full" />
          <Skel className="h-8 w-3/4" />
        </div>
      ))}
    </div>
  )
}

// The button that fetches the next page. When the list ends, one line says why. How many are shown is left to screen readers.
function LoadMore({ shown, total, hasMore, loading, error, onMore }: { shown: number; total: number; hasMore: boolean; loading: boolean; error: Failure | null; onMore: () => void }) {
  if (error) {
    return (
      <div className="mt-4">
        <ErrorBox error={error} onRetry={onMore} title="Couldn’t load more" compactMode />
      </div>
    )
  }
  return (
    <div className="mt-6 flex flex-col items-center gap-3 text-center">
      {hasMore ? (
        <button type="button" className="dc-btn dc-btn--more" onClick={onMore} disabled={loading} aria-busy={loading}>
          {loading ? <Spinner size={16} /> : <ChevronDown aria-hidden="true" />}
          {loading ? "Loading" : "Load more"}
        </button>
      ) : (
        <p className="max-w-md text-[12.5px] leading-relaxed text-[var(--dc-dim)]">{total > 1000 ? "End of the list. GitHub only returns the first 1,000 results of a search." : "That is everything GitHub returned for this search."}</p>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {plural(shown, "repository", "repositories")} shown
      </span>
    </div>
  )
}

// ─── Filters ────────────────────────────────────────────────────────────────
// Every filter is one part of the plan, so the chips under the box, the address and the request always agree. They apply as you
// choose; clicks that come quickly send one request (see useSearch). Each group shows its current choice on the right, in the
// accent when it differs from the default.
function FilterGroup({ title, value, changed, children }: { title: string; value?: string; changed?: boolean; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 border-0 border-t border-[var(--dc-line)] p-0 pt-5 first:border-t-0 first:pt-0">
      <legend className="mb-2.5 flex w-full items-center justify-between gap-3 p-0">
        <span className="dc-label">{title}</span>
        {value ? <span className={cx("min-w-0 truncate text-[12px]", changed ? "text-[var(--dc-ac)]" : "text-[var(--dc-dim)]")}>{value}</span> : null}
      </legend>
      {children}
    </fieldset>
  )
}

const partLabel = (plan: Plan, id: string) => planParts(plan).find(p => p.id === id)?.label ?? ""
const OWNER_PATTERN = /^@?[A-Za-z0-9-]{1,39}$/

function LanguageFilterGroup({ plan, onChange }: { plan: Plan; onChange: (patch: Partial<Plan>) => void }) {
  const languages = [...LANGUAGES, ...plan.languages.filter(l => !LANGUAGE_SET.has(l))]
  const full = plan.languages.length >= MAX_LANGUAGES
  const selectedLanguages = useMemo(() => new Set(plan.languages), [plan.languages])
  const [find, setFind] = useState("")
  const findId = useId()
  const needle = find.trim().toLowerCase()
  const listed = needle ? languages.filter(name => name.toLowerCase().includes(needle)) : languages

  const toggleLanguage = (name: string) => {
    if (selectedLanguages.has(name)) onChange({ languages: plan.languages.filter(l => l !== name) })
    else if (!full) onChange({ languages: [...plan.languages, name] })
  }

  return (
    <FilterGroup title="Language" value={plan.languages.length > 0 ? `${plan.languages.length} of ${MAX_LANGUAGES}` : "Any"} changed={plan.languages.length > 0}>
      <div className="relative mb-2">
        <label htmlFor={findId} className="sr-only">
          Find a language
        </label>
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dc-dim)]" aria-hidden="true" />
        <input id={findId} className="dc-input" value={find} placeholder="Find a language" maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={e => setFind(e.target.value)} />
      </div>
      <div role="group" aria-label="Language" className="dc-scroll grid max-h-[264px] grid-cols-2 content-start gap-1 overflow-y-auto pr-1">
        {listed.map(name => {
          const on = selectedLanguages.has(name)
          return (
            <button key={name} type="button" role="checkbox" aria-checked={on} disabled={!on && full} onClick={() => toggleLanguage(name)} className="dc-pick dc-f">
              <LangLogo name={name} size={14} />
              <span className="min-w-0 truncate">{name}</span>
            </button>
          )
        })}
      </div>
      {listed.length === 0 ? <p className="mt-2 text-[12px] text-[var(--dc-dim)]">No language matches “{find.trim()}”.</p> : null}
      {full ? <p className="mt-2 text-[12px] text-[var(--dc-dim)]">Up to {MAX_LANGUAGES} languages at once. Untick one to pick another.</p> : null}
    </FilterGroup>
  )
}

function LicenseFilterGroup({ plan, onChange }: { plan: Plan; onChange: (patch: Partial<Plan>) => void }) {
  return (
    <FilterGroup title="License" value={plan.license ? licenseOf(plan.license) : "Any"} changed={plan.license !== null}>
      <div role="radiogroup" aria-label="License" onKeyDown={rovingKeyDown} className="grid grid-cols-2 gap-1">
        {[{ key: "", label: "Any" }, ...LICENSES].map(l => {
          const on = (plan.license ?? "") === l.key
          return (
            <button key={l.key || "any"} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-roving="" onClick={() => onChange({ license: l.key || null })} className="dc-pick dc-f">
              <span className="min-w-0 truncate">{l.label}</span>
            </button>
          )
        })}
      </div>
    </FilterGroup>
  )
}

function OwnerFilterGroup({ plan, onChange }: { plan: Plan; onChange: (patch: Partial<Plan>) => void }) {
  const [owner, setOwner] = useState(plan.org ?? "")
  const [syncedOwner, setSyncedOwner] = useState(plan.org)
  const [ownerBad, setOwnerBad] = useState(false)
  // A chip taken out (or a new search) changes the owner from outside: the field follows.
  if (plan.org !== syncedOwner) {
    setSyncedOwner(plan.org)
    setOwner(plan.org ?? "")
    setOwnerBad(false)
  }
  const ownerId = useId()

  const commitOwner = () => {
    const value = owner.trim()
    if (value === "") {
      setOwnerBad(false)
      if (plan.org !== null) onChange({ org: null })
      return
    }
    if (!OWNER_PATTERN.test(value)) {
      setOwnerBad(true)
      return
    }
    setOwnerBad(false)
    const next = value.replace(/^@/, "")
    if (next !== plan.org) onChange({ org: next })
  }

  return (
    <FilterGroup title="Owner" value={plan.org ? plan.org : "Anyone"} changed={plan.org !== null}>
      <div className="relative">
        <label htmlFor={ownerId} className="sr-only">
          Owner, a GitHub username or organisation
        </label>
        <User className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--dc-dim)]" aria-hidden="true" />
        <input
          id={ownerId}
          className="dc-input"
          value={owner}
          placeholder="vercel, rust-lang …"
          maxLength={40}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={ownerBad || undefined}
          aria-describedby={ownerBad ? `${ownerId}-help` : undefined}
          onChange={e => {
            setOwner(e.target.value)
            setOwnerBad(false)
          }}
          onBlur={commitOwner}
          onKeyDown={e => {
            if (e.key === "Enter") {
              e.preventDefault()
              commitOwner()
            }
          }}
        />
      </div>
      {ownerBad ? (
        <p id={`${ownerId}-help`} className="mt-2 text-[12px] text-[var(--dc-rose)]">
          Use a GitHub username or organisation: letters, numbers and hyphens.
        </p>
      ) : null}
    </FilterGroup>
  )
}

function RepositoryFilterGroups({ plan, onChange }: { plan: Plan; onChange: (patch: Partial<Plan>) => void }) {
  return (
    <>
      <FilterGroup title="Stars" value={partLabel(plan, "stars") || "Any"} changed={plan.minStars !== null || plan.maxStars !== null}>
        <Seg label="Stars" value={plan.maxStars !== null ? -1 : plan.minStars} options={STAR_CHOICES} onChange={v => onChange({ minStars: v, maxStars: null })} />
      </FilterGroup>
      <FilterGroup title="Forks" value={partLabel(plan, "forks") || "Any"} changed={plan.minForks !== null}>
        <Seg label="Forks" value={plan.minForks} options={FORK_CHOICES} onChange={v => onChange({ minForks: v })} />
      </FilterGroup>
      <FilterGroup title="Updated" value={partLabel(plan, "pushed") || "Any"} changed={plan.pushedDays !== null}>
        <Seg label="Updated within" value={plan.pushedDays} options={PUSHED_CHOICES} onChange={v => onChange({ pushedDays: v })} />
      </FilterGroup>
      <FilterGroup title="Created" value={partLabel(plan, "created") || "Any"} changed={plan.createdDays !== null}>
        <Seg label="Created within" value={plan.createdDays} options={CREATED_CHOICES} onChange={v => onChange({ createdDays: v })} />
      </FilterGroup>
      <FilterGroup title="Archived" value={plan.archived === "only" ? "Only" : plan.archived === "hide" ? "Hidden" : "Included"} changed={plan.archived !== "hide"}>
        <Seg label="Archived repositories" value={plan.archived ?? "all"} options={ARCHIVED_CHOICES} onChange={v => onChange({ archived: v === "all" ? null : v })} />
      </FilterGroup>
      <FilterGroup title="Kind">
        <Toggle checked={plan.template} onChange={next => onChange({ template: next })} label="Templates only" hint="Starting points their owner marked to copy" />
      </FilterGroup>
    </>
  )
}

function FilterPanel({ plan, onChange }: { plan: Plan; onChange: (patch: Partial<Plan>) => void }) {
  return (
    <div className="space-y-5">
      <LanguageFilterGroup plan={plan} onChange={onChange} />
      <LicenseFilterGroup plan={plan} onChange={onChange} />
      <OwnerFilterGroup plan={plan} onChange={onChange} />
      <RepositoryFilterGroups plan={plan} onChange={onChange} />
    </div>
  )
}
const licenseOf = (key: string) => LICENSES.find(l => l.key === key)?.label ?? key

function FiltersSheet({
  open,
  onOpenChange,
  trigger,
  plan,
  onChange,
  onReset,
  canReset,
  activeCount,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactNode
  plan: Plan
  onChange: (patch: Partial<Plan>) => void
  onReset: () => void
  canReset: boolean
  activeCount: number
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* A real trigger lets Radix hand focus back to the button when the sheet closes. */}
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="left" showCloseButton={false} data-accent="sky" className="dc-root dc-sheet gap-0 border-[var(--dc-line2)] bg-[var(--dc-bg)] p-0 text-[var(--dc-fg)]" style={{ width: "min(100vw - 24px, 400px)", maxWidth: "none" }}>
        <SheetHeader className="flex-row items-center justify-between gap-3 border-b border-[var(--dc-line)] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-[6px] border border-[var(--dc-line2)] bg-[var(--dc-s2)] text-[var(--dc-ac)]">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <SheetTitle className="text-[14px] font-semibold tracking-tight text-[var(--dc-fg)]">Filters</SheetTitle>
              <SheetDescription className="mt-0.5 text-[12.5px] text-[var(--dc-mut)]">{activeCount > 0 ? `${activeCount} applied, as you choose` : "Applied as you choose"}</SheetDescription>
            </div>
          </div>
          <SheetClose asChild>
            <button type="button" aria-label="Close filters" className="dc-btn dc-btn--ghost dc-btn--icon">
              <X aria-hidden="true" />
            </button>
          </SheetClose>
        </SheetHeader>
        <div className="dc-scroll min-h-0 flex-1 overflow-y-auto p-4">
          <FilterPanel plan={plan} onChange={onChange} />
        </div>
        <div className="flex items-center gap-2 border-t border-[var(--dc-line)] p-4">
          <button type="button" className="dc-btn" onClick={onReset} disabled={!canReset}>
            <RotateCcw aria-hidden="true" /> Reset
          </button>
          <SheetClose asChild>
            <button type="button" className="dc-btn dc-btn--primary flex-1">
              Done
            </button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  )
}

const MENU_CLASS = "dc-root w-[300px] rounded-[6px] border border-[var(--dc-line2)] bg-[var(--dc-s2)] p-1.5 text-[var(--dc-fg)] shadow-[0_28px_60px_-16px_rgba(0,0,0,.85)]"
const MENU_ITEM = "cursor-pointer items-start gap-3 rounded-[6px] py-2 pl-2.5 pr-8 text-[var(--dc-fg)] focus:bg-[var(--dc-s3)] focus:text-[var(--dc-fg)]"

function SortMenu({ sort, onChange, partial }: { sort: SortOption; onChange: (sort: SortOption) => void; partial: boolean }) {
  const current = SORTS.find(s => s.value === sort) ?? SORTS[0]
  return (
    // Not modal: the page stays reachable and keeps its scrollbar, so nothing shifts when the menu opens.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" className="dc-btn">
          <current.icon className="text-[var(--dc-mut)]" aria-hidden="true" />
          {/* The word "Sort" is only drawn from 640px, but a screen reader always hears it. */}
          <span className="text-[var(--dc-dim)] max-sm:sr-only">Sort</span> <span>{SORT_LABELS[current.value]}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} data-accent="sky" className={MENU_CLASS}>
        <div className="px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-[var(--dc-dim)]">Sort by</div>
        <DropdownMenuRadioGroup value={current.value} onValueChange={value => onChange(value as SortOption)}>
          {SORTS.map(s => (
            <DropdownMenuRadioItem key={s.value} value={s.value} className={MENU_ITEM}>
              <s.icon className="mt-0.5 size-4 shrink-0 text-[var(--dc-mut)]" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-medium leading-tight">{SORT_LABELS[s.value]}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-[var(--dc-dim)]">{s.hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {partial ? <p className="px-2.5 pb-1.5 pt-2 text-[12px] leading-snug text-[var(--dc-dim)]">“{SORT_LABELS.reliable}” orders the repositories loaded so far. Load more to bring in the next ones.</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ─── Compare ────────────────────────────────────────────────────────────────
function CompareTray({ items, onRemove, onClear, onOpen }: { items: Repo[]; onRemove: (fullName: string) => void; onClear: () => void; onOpen: () => void }) {
  return (
    <div className="dc-tray dc-root" data-accent="sky" role="region" aria-label="Repositories to compare">
      <p className="m-0 min-w-0 flex-1 text-[13px] text-[var(--dc-mut)] sm:hidden">{items.length} selected</p>
      <ul>
        {items.map(r => (
          <li key={r.fullName}>
            <span title={r.fullName}>{r.name}</span>
            <button type="button" aria-label={`Remove ${r.fullName} from the comparison`} onClick={() => onRemove(r.fullName)}>
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="dc-btn dc-btn--ghost dc-btn--sm" onClick={onClear}>
        Clear
      </button>
      <button type="button" className="dc-btn dc-btn--primary dc-btn--sm" disabled={items.length < 2} onClick={onOpen}>
        <ArrowLeftRight aria-hidden="true" /> Compare
      </button>
    </div>
  )
}

type Cell = { text: string; value: number | null; better: "high" | "low" | null }

function CompareSheet({ open, onOpenChange, items, now, onOpenRepo }: { open: boolean; onOpenChange: (open: boolean) => void; items: Repo[]; now: number; onOpenRepo: (fullName: string) => void }) {
  const days = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? (now - Date.parse(iso)) / 86_400_000 : null)
  const rows: Array<{ label: string; cells: Cell[] }> = [
    { label: "Stars", cells: items.map(r => ({ text: grouped(r.stars), value: r.stars, better: "high" })) },
    { label: "Forks", cells: items.map(r => ({ text: grouped(r.forks), value: r.forks, better: "high" })) },
    { label: "Open issues", cells: items.map(r => ({ text: grouped(r.openIssues), value: r.openIssues, better: "low" })) },
    { label: "Last update", cells: items.map(r => ({ text: timeAgo(r.updatedAt, now), value: days(r.updatedAt), better: "low" })) },
    { label: "Reliability", cells: items.map(r => ({ text: `${Math.round(r.reliabilityScore)} · ${scoreLabel(r.reliabilityScore)}`, value: Math.round(r.reliabilityScore), better: "high" })) },
    { label: "License", cells: items.map(r => ({ text: r.license ?? "None found", value: null, better: null })) },
    { label: "Language", cells: items.map(r => ({ text: r.language ?? DOCS_LANGUAGE, value: null, better: null })) },
    { label: "Created", cells: items.map(r => ({ text: formatDate(r.createdAt), value: null, better: null })) },
    { label: "Frameworks", cells: items.map(r => ({ text: r.frameworks.length > 0 ? r.frameworks.join(", ") : "None detected", value: null, better: null })) },
  ]
  // The best value is lit only when the repositories differ, so a tie is not presented as a win.
  const best = (cells: Cell[]): number[] => {
    const numbers = cells.map(c => c.value)
    const known = numbers.filter((v): v is number => v !== null)
    const mode = cells[0]?.better
    if (!mode || known.length < 2 || new Set(known).size < 2) return []
    const target = mode === "high" ? Math.max(...known) : Math.min(...known)
    return numbers.flatMap((v, i) => (v === target ? [i] : []))
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton={false} data-accent="sky" className="dc-root dc-sheet gap-0 border-[var(--dc-line2)] bg-[var(--dc-bg)] p-0 text-[var(--dc-fg)]" style={{ width: "min(100vw, 980px)", maxWidth: "none" }}>
        <SheetHeader className="flex-row items-center justify-between gap-3 border-b border-[var(--dc-line)] p-4 sm:px-8">
          <div className="min-w-0">
            <SheetTitle className="text-[15px] font-semibold tracking-tight text-[var(--dc-fg)]">Compare</SheetTitle>
            <SheetDescription className="mt-0.5 text-[12.5px] text-[var(--dc-mut)]">The best value in each row is lit when the repositories differ.</SheetDescription>
          </div>
          <SheetClose asChild>
            <button type="button" aria-label="Close comparison" className="dc-btn dc-btn--ghost dc-btn--icon shrink-0">
              <X aria-hidden="true" />
            </button>
          </SheetClose>
        </SheetHeader>
        <div className="dc-scroll min-h-0 flex-1 overflow-auto px-4 pb-10 pt-4 sm:px-8">
          <table className="dc-compare" style={cssVars({ "--n": items.length })}>
            <thead>
              <tr>
                <th scope="col" className="w-[124px]">
                  <span className="sr-only">Figure</span>
                </th>
                {items.map(r => (
                  <th key={r.fullName} scope="col">
                    <button type="button" className="dc-f flex w-full min-w-0 flex-col items-start gap-2 text-left sm:flex-row sm:items-center sm:gap-2.5" title={r.fullName} onClick={() => onOpenRepo(r.fullName)} aria-label={`Open details for ${r.fullName}`}>
                      <Avatar src={r.ownerAvatar ?? ""} name={r.owner} size={28} />
                      <span className="min-w-0 max-w-full max-sm:w-full">
                        <span className="block truncate text-[12px] text-[var(--dc-dim)]">{r.owner}/</span>
                        <span className="dc-clamp3 text-[13px] font-semibold text-[var(--dc-fg)]">{softBreaks(r.name)}</span>
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const lit = new Set(best(row.cells))
                return (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {row.cells.map((cell, i) => (
                      <td key={items[i].fullName} className={cx("dc-num", lit.has(i) && "dc-best")}>
                        {cell.text}
                        {lit.has(i) ? <span className="sr-only"> (best)</span> : null}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ─── A repository's panel ───────────────────────────────────────────────────
// Everything here is read from the payload /api/discovery/detail sends. A line that comes out of a README says which heading it came
// from; a check that could not run says so instead of passing. Links built from GitHub's data only ever point at github.com.
const COMMIT_PATTERN = /^[0-9a-f]{7,40}$/i
const LOGIN_PATTERN = /^[A-Za-z0-9-]{1,39}$/

function Source({ from }: { from: string }) {
  return (
    <p className="dc-source">
      <span className="dc-sl" aria-hidden="true">//</span>from the README, “{from}”
    </p>
  )
}

function SectionTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-4">
      <h2 className="os-eyebrow m-0">
        <span className="dc-sl" aria-hidden="true">//</span>{children}
      </h2>
      {hint ? <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--dc-dim)]">{hint}</p> : null}
    </div>
  )
}

function Facts({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border border-[var(--dc-line)] bg-[var(--dc-line)] sm:grid-cols-4">
      {items.map(item => (
        <div key={item.label} className="min-w-0 bg-[var(--dc-s1)] px-4 py-3">
          <dt className="dc-label">{item.label}</dt>
          <dd className="dc-num m-0 mt-1 break-words text-[14px] font-semibold text-[var(--dc-fg)]">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Bullets({ items, from }: { items: string[]; from: string }) {
  return (
    <div>
      <ul className="m-0 list-none space-y-2 p-0">
        {items.map((item, i) => (
          <li key={`${i}-${item}`} className="dc-prose grid grid-cols-[14px_minmax(0,1fr)] gap-2">
            <span className="text-[var(--dc-ac)]" aria-hidden="true">
              ›
            </span>
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
      <Source from={from} />
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <Skel className="h-20 w-full" />
      <Skel className="h-4 w-4/5" />
      <Skel className="h-4 w-3/5" />
      <Skel className="h-40 w-full" />
      <Skel className="h-32 w-full" />
    </div>
  )
}

function OverviewSection({ payload, now }: { payload: DetailPayload; now: number }) {
  const { repo, detail, readme } = payload
  const refined = refineReliabilityScore(repo, detail)
  const score = Math.round(refined.score)
  const site = webUrl(repo.homepage)
  const summary = readme?.summary || repo.description || "This repository has no description."
  return (
    <section data-sec="overview" className="dc-sec space-y-6 pb-10">
      <div>
        <SectionTitle>what it is</SectionTitle>
        <p className="dc-prose m-0 break-words">{summary}</p>
        {readme?.summary ? <Source from="first paragraph" /> : null}
      </div>

      <Facts
        items={[
          { label: "Stars", value: grouped(repo.stars) },
          { label: "Forks", value: grouped(repo.forks) },
          { label: "Open issues", value: grouped(repo.openIssues) },
          { label: "Watchers", value: grouped(repo.watchers) },
          { label: "License", value: repo.license ?? "None found" },
          { label: "Created", value: formatDate(repo.createdAt) },
          { label: "Last push", value: timeAgo(repo.updatedAt, now) },
          { label: "Website", value: site ? <ExternalA href={site.href}>{site.host}</ExternalA> : "None listed" },
        ]}
      />

      <div className="dc-panel p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="dc-title m-0">Reliability</h3>
          <span className="dc-num text-[18px] font-semibold" style={{ color: meterColor(score) }}>
            {score}
            <span className="ml-2 text-[13px] font-medium">{scoreLabel(score)}</span>
          </span>
        </div>
        <div className="dc-meter dc-meter--lg mt-3" role="img" aria-label={`Reliability ${score} out of 100, ${scoreLabel(score)}`}>
          <i style={cssVars({ "--w": Math.max(0.02, score / 100), "--c": meterColor(score) })} />
        </div>
        <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-x-6 gap-y-2 p-0 sm:grid-cols-2">
          {refined.factors.map(f => (
            <li key={f.label} className="flex items-start gap-2 text-[13px] leading-snug">
              {f.met ? <Check className="mt-px size-4 shrink-0 text-[var(--dc-ok)]" aria-label="Met" /> : <X className="mt-px size-4 shrink-0 text-[var(--dc-dim)]" aria-label="Not met" />}
              <span className={f.met ? "text-[var(--dc-fg)]" : "text-[var(--dc-dim)]"}>{f.label}</span>
              {f.met && f.points > 0 ? <span className="dc-num ml-auto shrink-0 text-[var(--dc-dim)]">+{f.points}</span> : null}
            </li>
          ))}
        </ul>
        <p className="mb-0 mt-4 text-[12px] leading-relaxed text-[var(--dc-dim)]">A checklist worked out from public data, not a verdict. Every check is listed, and the cards show a quicker version of it.</p>
      </div>

      {readme?.why ? (
        <div>
          <SectionTitle>why it exists</SectionTitle>
          <p className="dc-prose m-0 break-words">{readme.why.text}</p>
          <Source from={readme.why.from} />
        </div>
      ) : null}
      {readme?.useCases ? (
        <div>
          <SectionTitle>who it is for</SectionTitle>
          <Bullets items={readme.useCases.items} from={readme.useCases.from} />
        </div>
      ) : null}
      {readme?.features ? (
        <div>
          <SectionTitle>what it can do</SectionTitle>
          <Bullets items={readme.features.items} from={readme.features.from} />
        </div>
      ) : null}

      {repo.topics.length > 0 ? (
        <div>
          <SectionTitle>topics</SectionTitle>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {repo.topics.map(topic => (
              <li key={topic} className="dc-tag gap-1.5">
                {logoOf(topic) ? <LangLogo name={topic} size={12} /> : null}
                {topic}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

type StartWay = NonNullable<Guide["ways"]>[number]
type StartWays = NonNullable<Guide["ways"]>

function StartWayPicker({ ways, way, wayId, onPick }: { ways: StartWays; way: StartWay; wayId: string; onPick: (id: string) => void }) {
  if (ways.length > 1) {
    return (
      <div role="radiogroup" aria-label="Way to start" onKeyDown={rovingKeyDown} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ways.map(w => (
          <button key={w.id} type="button" role="radio" aria-checked={w.id === wayId} tabIndex={w.id === wayId ? 0 : -1} data-roving="" onClick={() => onPick(w.id)} className="dc-opt">
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--dc-fg)]">{w.title}</span>
              {w.note ? <span className="mt-0.5 block text-[12px] leading-snug text-[var(--dc-dim)]">{w.note}</span> : null}
            </span>
          </button>
        ))}
      </div>
    )
  }
  return way.note ? <p className="dc-prose m-0">{way.note}</p> : null
}

function StartProgress({ way, doneSteps, doneCount, total, onReset }: { way: StartWay; doneSteps: ReadonlySet<number>; doneCount: number; total: number; onReset: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <div className="dc-bar min-w-0 flex-1" aria-hidden="true">
        {way.steps.map((_, i) => (
          <i key={i} data-on={doneSteps.has(i) ? "" : undefined} />
        ))}
      </div>
      <span className="dc-num shrink-0 text-[12px] text-[var(--dc-mut)]" role="status">
        {doneCount} of {total} done
      </span>
      {doneCount > 0 ? (
        <button type="button" className="dc-keybtn" onClick={onReset}>
          <RotateCcw className="ml-1 size-3.5" aria-hidden="true" /> Reset
        </button>
      ) : null}
    </div>
  )
}

function StartSteps({ way, doneSteps, onToggle }: { way: StartWay; doneSteps: ReadonlySet<number>; onToggle: (index: number) => void }) {
  return (
    <ol className="dc-run">
      {way.steps.map((step, i) => {
        const id = `dc-step-${way.id}-${i}`
        return (
          <li key={`${way.id}-${i}`} data-done={doneSteps.has(i) ? "" : undefined}>
            <input type="checkbox" id={id} className="dc-tick" checked={doneSteps.has(i)} onChange={() => onToggle(i)} aria-label={`Mark “${step.label}” as done`} />
            <div className="min-w-0">
              <h3 className="m-0 text-[14px] font-semibold leading-snug text-[var(--dc-fg)]">{step.label}</h3>
              {step.commands.map(cmd => (
                <div key={cmd} className="relative mt-2.5">
                  <code className="dc-cmd">{cmd}</code>
                  <CopyButton text={cmd} label={`Copy: ${cmd}`} className="absolute right-1.5 top-1.5" />
                </div>
              ))}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function StartWayContent({ ways, way, wayId, doneSteps, doneCount, total, onPick, onReset, onToggle }: {
  ways: StartWays
  way: StartWay | null
  wayId: string
  doneSteps: ReadonlySet<number>
  doneCount: number
  total: number
  onPick: (id: string) => void
  onReset: () => void
  onToggle: (index: number) => void
}) {
  if (!way) {
    return <p className="dc-prose m-0">No start steps could be worked out from this repository’s files. The README on GitHub is the place to look.</p>
  }
  return (
    <div className="space-y-5">
      <StartWayPicker ways={ways} way={way} wayId={wayId} onPick={onPick} />
      <StartProgress way={way} doneSteps={doneSteps} doneCount={doneCount} total={total} onReset={onReset} />
      <StartSteps way={way} doneSteps={doneSteps} onToggle={onToggle} />
    </div>
  )
}

function StartSupplementalContent({ guide, readme }: { guide: Guide | null; readme: ReadmeInsight | null }) {
  const own = guide?.readme ?? readme?.start ?? null
  return (
    <>
      {guide?.env ? (
        <div>
          <h3 className="dc-title m-0 mb-2">Settings it asks for</h3>
          <p className="dc-prose m-0 mb-3">
            Copy <code className="dc-mono text-[var(--dc-fg)]">{guide.env.file}</code> and fill in these names:
          </p>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {guide.env.names.map(name => (
              <li key={name} className="dc-tag dc-mono">
                {name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {guide && (guide.ports.length > 0 || guide.services.length > 0) ? (
        <p className="dc-prose m-0">
          {guide.services.length > 0 ? <>Services in its compose file: {guide.services.join(", ")}. </> : null}
          {guide.ports.length > 0 ? <>Ports it publishes: {guide.ports.join(", ")}.</> : null}
        </p>
      ) : null}
      {own && own.lines.length > 0 ? (
        <div>
          <h3 className="dc-title m-0 mb-2">The README’s own steps</h3>
          <code className="dc-cmd">{own.lines.join("\n")}</code>
          <p className="dc-source">
            <span className="dc-sl" aria-hidden="true">//</span>from the README, “{own.from}”
          </p>
        </div>
      ) : null}
      {guide && guide.notes.length > 0 ? (
        <ul className="m-0 list-none space-y-1.5 p-0">
          {guide.notes.map(note => (
            <li key={note} className="text-[12.5px] leading-relaxed text-[var(--dc-dim)] [overflow-wrap:anywhere]">
              {note}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}
function StartSection({ fullName, payload }: { fullName: string; payload: DetailPayload }) {
  const { guide, readme } = payload
  const progress = useRunProgress(fullName)
  const doneSteps = useMemo(() => new Set(progress.done), [progress.done])
  const ways = guide?.ways ?? []
  const wayId = ways.some(w => w.id === progress.way) ? progress.way : (ways[0]?.id ?? "")
  const way = ways.find(w => w.id === wayId) ?? null
  const total = way?.steps.length ?? 0
  const doneCount = progress.done.filter(i => i < total).length

  return (
    <section data-sec="start" className="dc-sec space-y-6 pb-10">
      <SectionTitle hint="Worked out from the files in the repository’s root. Nothing is run, and no value from an environment file is ever shown.">how to start it</SectionTitle>
      <StartWayContent
        ways={ways}
        way={way}
        wayId={wayId}
        doneSteps={doneSteps}
        doneCount={doneCount}
        total={total}
        onPick={progress.pick}
        onReset={progress.reset}
        onToggle={progress.toggle}
      />
      <StartSupplementalContent guide={guide} readme={readme} />
    </section>
  )
}
function StackSection({ payload }: { payload: DetailPayload }) {
  const { repo, detail, readme } = payload
  const shown = detail.languages.filter(l => l.percent >= 0.5).slice(0, 8)
  const rest = Math.max(0, 100 - shown.reduce((sum, l) => sum + l.percent, 0))
  const frameworks = [...new Set<string>([...repo.frameworks, ...(detail.packageJsonFrameworks ?? [])])]
  const tools = (readme?.stack ?? []).filter(name => !frameworks.some(f => logoKey(f) === logoKey(name))).slice(0, 14)
  return (
    <section data-sec="stack" className="dc-sec space-y-6 pb-10">
      <SectionTitle>what it is built with</SectionTitle>

      {shown.length > 0 ? (
        <div>
          <div className="dc-stack-bar" role="img" aria-label={`Languages: ${shown.map(l => `${l.language} ${Math.round(l.percent)}%`).join(", ")}`}>
            {shown.map(l => (
              <i key={l.language} style={{ flexGrow: l.percent, background: langColor(l.language) }} />
            ))}
            {rest >= 0.5 ? <i style={{ flexGrow: rest, background: "var(--dc-line3)" }} /> : null}
          </div>
          <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-x-6 gap-y-2 p-0 sm:grid-cols-2">
            {shown.map(l => (
              <li key={l.language} className="flex items-center gap-2.5 text-[13px]">
                <LangLogo name={l.language} size={16} />
                <span className="min-w-0 flex-1 truncate text-[var(--dc-fg)]">{l.language}</span>
                <span className="dc-num text-[var(--dc-mut)]">{l.percent < 1 ? "<1" : Math.round(l.percent)}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="dc-prose m-0">GitHub lists no programming language for this repository.</p>
      )}

      {frameworks.length > 0 ? (
        <div>
          <h3 className="dc-title m-0 mb-2.5">Frameworks</h3>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {frameworks.map(name => (
              <li key={name} className="dc-tag dc-tag--fw gap-1.5">
                <LangLogo name={name} size={12} />
                {name}
              </li>
            ))}
          </ul>
          <p className="mb-0 mt-2.5 text-[12px] text-[var(--dc-dim)]">Found in the topics and, for JavaScript projects, in package.json.</p>
        </div>
      ) : null}

      {tools.length > 0 ? (
        <div>
          <h3 className="dc-title m-0 mb-2.5">Tools the README names</h3>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {tools.map(name => (
              <li key={name} className="dc-tag gap-1.5">
                {logoOf(name) ? <LangLogo name={name} size={12} /> : null}
                {name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

function ActivitySection({ payload, now }: { payload: DetailPayload; now: number }) {
  const { repo, detail } = payload
  const activity = activityOf(repo.updatedAt, now)
  const release = detail.latestRelease
  const releaseUrl = release ? githubUrl(release.htmlUrl) : null
  return (
    <section data-sec="activity" className="dc-sec space-y-6 pb-4">
      <SectionTitle>how alive it is</SectionTitle>

      <div className="dc-panel flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
        <div>
          <p className="dc-label m-0">Last push</p>
          <p className="dc-num m-0 mt-1 text-[14px] font-semibold text-[var(--dc-fg)]">
            {timeAgo(repo.updatedAt, now)} <span className="text-[13px] font-normal text-[var(--dc-dim)]">· {formatDate(repo.updatedAt)}</span>
          </p>
        </div>
        <span className="dc-act !mt-0 text-[13px]" style={{ color: TONE_VAR[activity.tone] }}>
          <i aria-hidden="true" />
          {activity.label}
        </span>
      </div>

      <div>
        <h3 className="dc-title m-0 mb-2.5">Latest release</h3>
        {release ? (
          <p className="dc-prose m-0">
            {releaseUrl ? <ExternalA href={releaseUrl}>{release.name || release.tagName}</ExternalA> : <span className="text-[var(--dc-fg)]">{release.name || release.tagName}</span>}
            {release.name && release.name !== release.tagName ? <span className="dc-mono text-[var(--dc-dim)]"> {release.tagName}</span> : null}
            <span className="text-[var(--dc-dim)]"> · {formatDate(release.publishedAt)}</span>
          </p>
        ) : (
          <p className="dc-prose m-0">No versioned release has been published.</p>
        )}
      </div>

      <div>
        <h3 className="dc-title m-0 mb-2.5">Recent commits</h3>
        {detail.recentCommits.length > 0 ? (
          <ul className="m-0 list-none divide-y divide-[var(--dc-line)] overflow-hidden rounded-[6px] border border-[var(--dc-line)] p-0">
            {detail.recentCommits.slice(0, 8).map(c => {
              const first = c.message.split("\n")[0] ?? ""
              const line = first.length > 140 ? `${first.slice(0, 139)}…` : first
              return (
                <li key={c.sha} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 bg-[var(--dc-s1)] px-4 py-2.5">
                  <span className="min-w-0 break-words text-[13px] text-[var(--dc-fg)]">{line}</span>
                  {COMMIT_PATTERN.test(c.sha) ? (
                    <ExternalA href={`https://github.com/${repo.fullName}/commit/${c.sha}`} className="dc-link dc-mono text-[12px]">
                      {c.sha.slice(0, 7)}
                    </ExternalA>
                  ) : null}
                  <span className="col-span-2 text-[12px] text-[var(--dc-dim)]">
                    {c.authorLogin ?? "unknown author"} · {timeAgo(c.date, now)}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="dc-prose m-0">GitHub returned no recent commits.</p>
        )}
      </div>

      <div>
        <h3 className="dc-title m-0 mb-2.5">Contributors</h3>
        {detail.contributors.length > 0 ? (
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
            {detail.contributors.slice(0, 10).map(c => (
              <li key={c.login} className="flex items-center gap-3 rounded-[6px] border border-[var(--dc-line)] bg-[var(--dc-s1)] px-3 py-2">
                <Avatar src={c.avatarUrl ?? ""} name={c.login} size={28} />
                <span className="min-w-0 flex-1 truncate text-[13px]">
                  {LOGIN_PATTERN.test(c.login) ? (
                    <ExternalA href={`https://github.com/${c.login}`}>{c.login}</ExternalA>
                  ) : (
                    c.login
                  )}
                </span>
                <span className="dc-num shrink-0 text-[12px] text-[var(--dc-dim)]">{plural(c.contributions, "commit")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dc-prose m-0">GitHub listed no contributors.</p>
        )}
      </div>
    </section>
  )
}

function useDetailSectionNavigation(ready: boolean, reduced: boolean) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [active, setActive] = useState<SectionKey>("overview")
  const lockRef = useRef(0)

  // Keep the section indicator in sync with the panel's scroll position.
  useEffect(() => {
    const root = scrollRef.current
    if (!root || !ready) return
    let frame = 0
    const read = () => {
      frame = 0
      if (lockRef.current) return
      const top = root.getBoundingClientRect().top
      let current: SectionKey = SECTION_KEYS[0]
      for (const key of SECTION_KEYS) {
        const element = root.querySelector<HTMLElement>(`[data-sec="${key}"]`)
        if (element && element.getBoundingClientRect().top - top <= 80) current = key
      }
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 2) current = SECTION_KEYS[SECTION_KEYS.length - 1]
      setActive(current)
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read)
    }
    root.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      root.removeEventListener("scroll", onScroll)
      window.cancelAnimationFrame(frame)
    }
  }, [ready])

  const jump = (key: SectionKey) => {
    setActive(key)
    window.clearTimeout(lockRef.current)
    lockRef.current = window.setTimeout(() => (lockRef.current = 0), reduced ? 50 : 800)
    scrollRef.current?.querySelector<HTMLElement>(`[data-sec="${key}"]`)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })
  }

  return { scrollRef, active, jump }
}

function DetailHeader({ repo, error, fullName, prev, next, onNavigate }: {
  repo: Repo | null
  error: Failure | null
  fullName: string
  prev: Repo | null
  next: Repo | null
  onNavigate: (fullName: string) => void
}) {
  return (
    <SheetHeader className="flex-col-reverse gap-2 border-b border-[var(--dc-line)] p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {repo ? (
          <Avatar src={repo.ownerAvatar ?? ""} name={repo.owner} size={40} eager />
        ) : error ? (
          <span className="size-10 shrink-0 rounded-[6px] border border-[var(--dc-line2)] bg-[var(--dc-s2)]" aria-hidden="true" />
        ) : (
          <Skel className="size-10 shrink-0 !rounded-[6px]" />
        )}
        <div className="min-w-0">
          <SheetTitle className="text-[15px] font-semibold leading-tight tracking-tight text-[var(--dc-fg)] [overflow-wrap:anywhere]">
            {repo ? (
              <>
                <span className="font-normal text-[var(--dc-dim)]">{softBreaks(repo.owner)}/</span>
                <wbr />
                {softBreaks(repo.name)}
              </>
            ) : (
              fullName
            )}
          </SheetTitle>
          <SheetDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--dc-mut)]">
            {repo ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <LangLogo name={repo.language} size={14} />
                  {repo.language ?? DOCS_LANGUAGE}
                </span>
                {repo.license ? <span>{repo.license}</span> : null}
                {repo.archived ? <span className="text-[var(--dc-amber)]">Archived</span> : null}
              </>
            ) : error ? (
              "Couldn’t load this repository"
            ) : (
              "Loading the repository"
            )}
          </SheetDescription>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
        <button type="button" className="dc-btn dc-btn--ghost dc-btn--icon" aria-label="Previous result" title={prev ? prev.fullName : undefined} disabled={!prev} onClick={() => prev && onNavigate(prev.fullName)}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <button type="button" className="dc-btn dc-btn--ghost dc-btn--icon" aria-label="Next result" title={next ? next.fullName : undefined} disabled={!next} onClick={() => next && onNavigate(next.fullName)}>
          <ChevronRight aria-hidden="true" />
        </button>
        <SheetClose asChild>
          <button type="button" className="dc-btn dc-btn--ghost dc-btn--icon" aria-label="Close details">
            <X aria-hidden="true" />
          </button>
        </SheetClose>
      </div>
    </SheetHeader>
  )
}

function DetailActions({ repo, href, fullName, saved, comparing, canCompare, onSave, onCompare }: {
  repo: Repo | null
  href: string | null
  fullName: string
  saved: boolean
  comparing: boolean
  canCompare: boolean
  onSave: (repo: Repo) => void
  onCompare: (repo: Repo) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-5 pt-5 sm:px-8">
      {href ? (
        <a className="dc-btn dc-btn--primary" href={href} target="_blank" rel="noopener noreferrer">
          <ExternalLink aria-hidden="true" /> Open on GitHub<span className="sr-only"> (new tab)</span>
        </a>
      ) : null}
      <Link className="dc-btn" href={gitlenseHref(fullName)}>
        <Search aria-hidden="true" /> Open in GitLense
      </Link>
      {repo ? (
        <>
          <button type="button" className="dc-btn" aria-pressed={saved} onClick={() => onSave(repo)}>
            <Bookmark className={saved ? "fill-current" : undefined} aria-hidden="true" /> {saved ? "Saved" : "Save"}
          </button>
          <button type="button" className="dc-btn" aria-pressed={comparing} disabled={!comparing && !canCompare} title={!comparing && !canCompare ? `Compare up to ${MAX_COMPARE} at a time` : undefined} onClick={() => onCompare(repo)}>
            <ArrowLeftRight aria-hidden="true" /> {comparing ? "Added to compare" : "Compare"}
          </button>
        </>
      ) : null}
    </div>
  )
}

function DetailSectionsContent({ data, error, loading, active, onJump, onReload, fullName, now }: {
  data: DetailPayload | null
  error: Failure | null
  loading: boolean
  active: SectionKey
  onJump: (key: SectionKey) => void
  onReload: () => void
  fullName: string
  now: number
}) {
  if (error) {
    return (
      <div className="px-4 pb-10 sm:px-8">
        <ErrorBox error={error} onRetry={onReload} title="Couldn’t load this repository" compactMode />
      </div>
    )
  }
  if (!data) {
    return loading ? (
      <div className="w-full max-w-[820px] px-4 pb-16 pt-4 sm:px-8">
        <DetailSkeleton />
      </div>
    ) : null
  }

  return (
    <>
      <nav aria-label="Sections" className="dc-jump">
        {DETAIL_SECTIONS.map(section => (
          <button key={section.key} type="button" aria-current={active === section.key ? "true" : undefined} onClick={() => onJump(section.key)}>
            {section.label}
          </button>
        ))}
      </nav>
      <div className="w-full max-w-[820px] px-4 pb-16 pt-8 sm:px-8">
        {data.partial.length > 0 ? (
          <div role="status" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--dc-line2)] bg-[var(--dc-s1)] px-4 py-3 text-[13px] text-[var(--dc-mut)]">
            <span>GitHub did not answer for: {data.partial.join(", ")}. Those parts are left out.</span>
            <button type="button" className="dc-btn dc-btn--sm" onClick={onReload}>
              <RefreshCw aria-hidden="true" /> Try again
            </button>
          </div>
        ) : null}
        <OverviewSection payload={data} now={now} />
        <StartSection fullName={fullName} payload={data} />
        <StackSection payload={data} />
        <ActivitySection payload={data} now={now} />
      </div>
    </>
  )
}

function DetailBody({
  fullName,
  list,
  now,
  isSaved,
  isComparing,
  canCompare,
  onNavigate,
  onSave,
  onCompare,
}: {
  fullName: string
  list: Repo[]
  now: number
  isSaved: (repo: Repo) => boolean
  isComparing: (fullName: string) => boolean
  canCompare: boolean
  onNavigate: (fullName: string) => void
  onSave: (repo: Repo) => void
  onCompare: (repo: Repo) => void
}) {
  const { data, error, loading, reload } = useDetail(fullName)
  const reduced = useReducedMotion()
  const { scrollRef, active, jump } = useDetailSectionNavigation(data !== null, reduced)
  const lower = fullName.toLowerCase()
  const index = list.findIndex(r => r.fullName.toLowerCase() === lower)
  const repo = data?.repo ?? list[index] ?? null
  const prev = index > 0 ? list[index - 1] : null
  const next = index >= 0 && index < list.length - 1 ? list[index + 1] : null
  const href = githubRepoUrl(repo?.fullName ?? fullName)
  const saved = repo ? isSaved(repo) : false
  const comparing = isComparing(fullName)

  return (
    <>
      <DetailHeader repo={repo} error={error} fullName={fullName} prev={prev} next={next} onNavigate={onNavigate} />
      <div ref={scrollRef} className="dc-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <DetailActions repo={repo} href={href} fullName={fullName} saved={saved} comparing={comparing} canCompare={canCompare} onSave={onSave} onCompare={onCompare} />
        <DetailSectionsContent data={data} error={error} loading={loading} active={active} onJump={jump} onReload={reload} fullName={fullName} now={now} />
      </div>
    </>
  )
}
function DetailsSheet({
  fullName,
  list,
  now,
  isSaved,
  isComparing,
  canCompare,
  onClose,
  onNavigate,
  onSave,
  onCompare,
}: {
  fullName: string
  list: Repo[]
  now: number
  isSaved: (repo: Repo) => boolean
  isComparing: (fullName: string) => boolean
  canCompare: boolean
  onClose: () => void
  onNavigate: (fullName: string) => void
  onSave: (repo: Repo) => void
  onCompare: (repo: Repo) => void
}) {
  // While the panel slides out the address is already empty; it keeps showing the repository that is leaving.
  const [last, setLast] = useState(fullName)
  if (fullName && fullName !== last) setLast(fullName)
  const shown = fullName || last
  return (
    <Sheet open={fullName !== ""} onOpenChange={open => !open && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        data-accent="sky"
        className="dc-root dc-sheet gap-0 border-[var(--dc-line2)] bg-[var(--dc-bg)] p-0 text-[var(--dc-fg)]"
        style={{ width: "min(100vw, 980px)", maxWidth: "none" }}
        onOpenAutoFocus={e => {
          // Focus the panel itself, so the first Tab lands on its first control instead of a button the person did not choose.
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
        onCloseAutoFocus={e => {
          // Back to the card the panel was opened from.
          e.preventDefault()
          const card = Array.from(document.querySelectorAll<HTMLElement>("button[aria-label^='Open details for ']")).find(b => b.getAttribute("aria-label") === `Open details for ${shown}`)
          card?.focus({ preventScroll: true })
        }}
      >
        {shown ? (
          <DetailBody
            key={shown}
            fullName={shown}
            list={list}
            now={now}
            isSaved={isSaved}
            isComparing={isComparing}
            canCompare={canCompare}
            onNavigate={onNavigate}
            onSave={onSave}
            onCompare={onCompare}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

// ─── The page ───────────────────────────────────────────────────────────────
const SORT_VALUES: ReadonlySet<SortOption> = new Set(SORTS.map(s => s.value))
// GitHub orders by these three. "Best match" and "Most reliable" are the same request: the second only reorders what came back.
const REQUEST_SORTS: ReadonlySet<SortOption> = new Set<SortOption>(["stars", "forks", "updated"])

function requestParams(plan: Plan): string {
  if (!isSearchable(plan)) return ""
  return planToParams({ ...plan, sort: plan.sort && REQUEST_SORTS.has(plan.sort) ? plan.sort : null }).toString()
}

/** How many filters were added or changed on top of what the sentence or the topic already said. */
function extraFilters(plan: Plan, base: Plan | null): number {
  const given = new Set(base ? planParts(base).map(p => `${p.id}|${p.label}`) : [])
  return planParts(plan).filter(p => p.kind !== "keyword" && !(p.kind === "archived" && plan.archived === "hide") && !given.has(`${p.id}|${p.label}`)).length
}

const sameFilters = (a: Plan, b: Plan) => JSON.stringify({ ...a, sort: null }) === JSON.stringify({ ...b, sort: null })

export default function DiscoveryPage() {
  return (
    <RequireAuth>
      <Discovery />
    </RequireAuth>
  )
}

function discoveryMode(text: string, searchable: boolean) {
  return text ? (searchable ? "sentence" : "nothing") : searchable ? "topic" : "idle"
}

function SearchStatus({ mode, tile, loading, error, total }: {
  mode: string
  tile: Tile | undefined
  loading: boolean
  error: Failure | null
  total: number
}) {
  if (mode === "nothing") return <>Nothing left to search for</>
  if (loading) {
    return (
      <span className="inline-flex items-center gap-2 text-[var(--dc-mut)]">
        <Spinner size={14} /> Searching GitHub
      </span>
    )
  }
  if (error) return <>Search failed</>
  return (
    <>
      {mode === "topic" && tile ? <b className="font-semibold text-[var(--dc-fg)]">{tile.label}</b> : null}
      {mode === "topic" && tile ? <span className="mx-2 text-[var(--dc-line3)]">·</span> : null}
      <span className="dc-num text-[var(--dc-mut)]">{plural(total, "repository", "repositories")}</span>
    </>
  )
}

function SearchResultsBody({
  mode, error, loading, items, total, hasMore, loadingMore, moreError, words, now, openName, flashKey,
  isSaved, isComparing, canCompare, onOpen, onSave, onCompare, onMore, onRetry, onBrowse,
}: {
  mode: string
  error: Failure | null
  loading: boolean
  items: Repo[]
  total: number
  hasMore: boolean
  loadingMore: boolean
  moreError: Failure | null
  words: string[]
  now: number
  openName: string
  flashKey: string
  isSaved: (repo: Repo) => boolean
  isComparing: (fullName: string) => boolean
  canCompare: boolean
  onOpen: (fullName: string) => void
  onSave: (repo: Repo) => void
  onCompare: (repo: Repo) => void
  onMore: () => void
  onRetry: () => void
  onBrowse: () => void
}) {
  if (mode === "nothing") {
    return (
      <Empty
        icon={<Search className="size-4" aria-hidden="true" />}
        title="Nothing left to search for"
        action={
          <button type="button" className="dc-btn mt-1" onClick={onBrowse}>
            Browse categories
          </button>
        }
      >
        Add a word, a language or a filter, or pick a category.
      </Empty>
    )
  }
  if (error) return <ErrorBox error={error} onRetry={onRetry} />
  if (loading) return <CardsSkeleton />
  if (items.length === 0) {
    return (
      <Empty icon={<Search className="size-4" aria-hidden="true" />} title="No repositories found">
        Try fewer words, or take a filter out.
      </Empty>
    )
  }
  return (
    <>
      <h2 className="sr-only">Results</h2>
      <div className="dc-grid grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((repo, index) => (
          <RepoCard
            key={repo.fullName}
            repo={repo}
            index={index}
            now={now}
            words={words}
            hot={openName.toLowerCase() === repo.fullName.toLowerCase()}
            flash={flashKey.toLowerCase() === repo.fullName.toLowerCase()}
            saved={isSaved(repo)}
            comparing={isComparing(repo.fullName)}
            canCompare={canCompare}
            onOpen={onOpen}
            onSave={onSave}
            onCompare={onCompare}
          />
        ))}
      </div>
      <LoadMore shown={items.length} total={total} hasMore={hasMore} loading={loadingMore} error={moreError} onMore={onMore} />
    </>
  )
}

function DiscoveryBrowse({ mode, cat, onPick, onSentence }: { mode: string; cat: string; onPick: (tile: Tile) => void; onSentence: (sentence: string) => void }) {
  return (
    <>
      {mode === "idle" || mode === "topic" ? <Tiles active={cat} onPick={onPick} /> : null}
      {mode === "idle" ? <StackStrip onPick={onSentence} /> : null}
    </>
  )
}

function DiscoveryResultsLayout({
  mode, plan, status, results, extra, canReset, filtersOpen, onFiltersOpenChange,
  onChangeFilters, onReset, sort, onChangeSort, hasMore, onBrowse,
}: {
  mode: string
  plan: Plan
  status: ReactNode
  results: ReactNode
  extra: number
  canReset: boolean
  filtersOpen: boolean
  onFiltersOpenChange: (open: boolean) => void
  onChangeFilters: (patch: Partial<Plan>) => void
  onReset: () => void
  sort: SortOption
  onChangeSort: (sort: SortOption) => void
  hasMore: boolean
  onBrowse: () => void
}) {
  if (mode === "idle") return null
  const trigger = (
    <button type="button" className="dc-btn dc-xl-hide">
      <SlidersHorizontal aria-hidden="true" /> Filters
      {extra > 0 ? (
        <span className="dc-count" aria-label={`${extra} applied`}>
          {extra}
        </span>
      ) : null}
    </button>
  )
  return (
    <div className="xl:grid xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start xl:gap-8">
      <aside aria-label="Filters" className="sticky top-20 hidden max-h-[calc(100vh-6rem)] self-start overflow-y-auto xl:block dc-scroll">
        <div className="dc-panel p-4">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="dc-title m-0 flex items-center gap-2.5">
              <SlidersHorizontal className="size-4 text-[var(--dc-ac)]" aria-hidden="true" /> Filters
            </h2>
            <button type="button" className="dc-btn dc-btn--ghost dc-btn--sm" onClick={onReset} disabled={!canReset}>
              <RotateCcw aria-hidden="true" /> Reset
            </button>
          </div>
          <FilterPanel plan={plan} onChange={onChangeFilters} />
        </div>
      </aside>

      <section aria-label="Results" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 min-w-0 text-[13px] text-[var(--dc-fg)]" role="status" aria-live="polite">{status}</p>
          <div className="flex flex-wrap items-center gap-2">
            {mode !== "nothing" ? <CopyButton text={() => window.location.href} label="Copy a link to this search" ghost={false} className="!size-9 max-sm:!size-10" /> : null}
            {mode === "sentence" || mode === "nothing" ? (
              <button type="button" className="dc-btn" onClick={onBrowse}>
                <ChevronLeft aria-hidden="true" /> Back to browse
              </button>
            ) : null}
            <FiltersSheet open={filtersOpen} onOpenChange={onFiltersOpenChange} trigger={trigger} plan={plan} onChange={onChangeFilters} onReset={onReset} canReset={canReset} activeCount={extra} />
            <SortMenu sort={sort} onChange={onChangeSort} partial={sort === "reliable" && hasMore} />
          </div>
        </div>
        {results}
      </section>
    </div>
  )
}

function DiscoveryOverlays({
  openName, items, now, isSaved, isComparing, canCompare, onClose, onNavigate, onSave, onCompare,
  compare, onRemoveCompare, onClearCompare, compareOpen, onCompareOpenChange, onCompareRepo, scrolled,
}: {
  openName: string
  items: Repo[]
  now: number
  isSaved: (repo: Repo) => boolean
  isComparing: (fullName: string) => boolean
  canCompare: boolean
  onClose: () => void
  onNavigate: (fullName: string) => void
  onSave: (repo: Repo) => void
  onCompare: (repo: Repo) => void
  compare: Repo[]
  onRemoveCompare: (fullName: string) => void
  onClearCompare: () => void
  compareOpen: boolean
  onCompareOpenChange: (open: boolean) => void
  onCompareRepo: (fullName: string) => void
  scrolled: boolean
}) {
  return (
    <>
      <DetailsSheet fullName={openName} list={items} now={now} isSaved={isSaved} isComparing={isComparing} canCompare={canCompare} onClose={onClose} onNavigate={onNavigate} onSave={onSave} onCompare={onCompare} />
      {compare.length > 0 ? <CompareTray items={compare} onRemove={onRemoveCompare} onClear={onClearCompare} onOpen={() => onCompareOpenChange(true)} /> : null}
      <CompareSheet open={compareOpen && compare.length >= 2} onOpenChange={onCompareOpenChange} items={compare} now={now} onOpenRepo={onCompareRepo} />
      <BackToTop visible={scrolled} raised={compare.length > 0} />
    </>
  )
}

function Discovery() {
  const [address, write] = useAddress()
  const { isSaved, toggle } = useBookmarks()
  const [now, setNow] = useState(() => Date.now())
  const [version, setVersion] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [compare, setCompare] = useState<Repo[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [flashKey, setFlashKey] = useState("")
  const scrolled = useScrolledPast(600)

  const { text, cat, plan, repo: openName } = address
  const tile = cat ? tileOf(cat) : undefined
  const searchable = isSearchable(plan)
  const mode = discoveryMode(text, searchable)
  const sort: SortOption = plan.sort && SORT_VALUES.has(plan.sort) ? plan.sort : "best-match"
  const search = useSearch(requestParams(plan), searchable)
  const items = useMemo(() => sortRepos(search.items, sort), [search.items, sort])
  const base = useMemo<Plan | null>(() => (text ? parsePrompt(text) : tile ? tilePlan(tile) : null), [text, tile])
  const canReset = base ? !sameFilters(plan, base) : filterCount(plan) > 0
  const extra = extraFilters(plan, base)

  const commit = useCallback(
    (next: { text: string; plan: Plan }) => {
      setNow(Date.now())
      write({ text: next.text, cat: "", plan: next.plan, repo: "" }, "push")
      setVersion(v => v + 1)
    },
    [write]
  )
  const fromSentence = (sentence: string) => {
    const parsed = parsePrompt(sentence)
    commit({ text: sentence, plan: { ...parsed, sort: parsed.sort ?? plan.sort } })
  }
  const backToStart = () => {
    write({ text: "", cat: "", plan: emptyPlan(), repo: "" }, "push")
    setVersion(v => v + 1)
  }
  const pickTile = (picked: Tile) => {
    if (cat === picked.id) {
      backToStart()
      return
    }
    setNow(Date.now())
    write({ text: "", cat: picked.id, plan: { ...tilePlan(picked), sort: plan.sort }, repo: "" }, "push")
    setVersion(v => v + 1)
  }
  const setPlan = (next: Plan) => write({ plan: next }, "replace")
  const changeFilters = (patch: Partial<Plan>) => setPlan({ ...plan, ...patch })
  const resetFilters = () => setPlan(base ? { ...base, sort: plan.sort } : { ...plan, ...PLAN_DEFAULT_FILTERS })
  const changeSort = (value: SortOption) => setPlan({ ...plan, sort: value === "best-match" ? null : value })

  // Opening adds one history entry, so Back closes the panel. Moving to another result replaces it.
  const open = useCallback(
    (fullName: string) => {
      if (openName) {
        write({ repo: fullName }, "replace")
        return
      }
      pushedForRepo = true
      write({ repo: fullName }, "push")
    },
    [openName, write]
  )
  const close = useCallback(() => {
    setFlashKey(openName)
    if (pushedForRepo) {
      pushedForRepo = false
      window.history.back()
    } else write({ repo: "" }, "replace")
  }, [openName, write])
  useEffect(() => {
    if (!openName) pushedForRepo = false
  }, [openName])
  useEffect(() => {
    if (!flashKey) return
    const id = window.setTimeout(() => setFlashKey(""), 1500)
    return () => window.clearTimeout(id)
  }, [flashKey])

  const save = (repo: Repo) => toggle("repo", { ...repo, savedFrom: "discovery" })
  const picked = (name: string) => compare.some(repo => repo.fullName === name)
  const toggleCompare = (repo: Repo) => setCompare(prev => (prev.some(item => item.fullName === repo.fullName) ? prev.filter(item => item.fullName !== repo.fullName) : prev.length >= MAX_COMPARE ? prev : [...prev, repo]))
  const canCompare = compare.length < MAX_COMPARE

  // "/" moves to the box from anywhere on the page that is not already a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const el = e.target instanceof HTMLElement ? e.target : null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      if (document.querySelector("[data-slot=sheet-content]")) return
      const box = document.getElementById(PROMPT_ID)
      if (!box) return
      e.preventDefault()
      box.focus()
      box.scrollIntoView({ block: "center" })
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const status = <SearchStatus mode={mode} tile={tile} loading={search.loading} error={search.error} total={search.total} />
  const results = (
    <SearchResultsBody
      mode={mode}
      error={search.error}
      loading={search.loading}
      items={items}
      total={search.total}
      hasMore={search.hasMore}
      loadingMore={search.loadingMore}
      moreError={search.moreError}
      words={search.words}
      now={now}
      openName={openName}
      flashKey={flashKey}
      isSaved={repo => isSaved("repo", repo)}
      isComparing={picked}
      canCompare={canCompare}
      onOpen={open}
      onSave={save}
      onCompare={toggleCompare}
      onMore={search.loadMore}
      onRetry={search.reload}
      onBrowse={backToStart}
    />
  )

  return (
    <div data-accent="sky" className="dc-root relative isolate min-h-dvh overflow-x-clip antialiased [color-scheme:dark]">
      <Navbar />
      <main className="relative mx-auto w-full max-w-[1280px] px-4 pb-28 sm:px-[24px] xl:pb-20">
        <Hero
          compact={text !== ""}
          prompt={
            <>
              <PromptBox text={text} version={version} plan={plan} level={search.level} words={search.words} onCommit={commit} onPlan={setPlan} onClear={backToStart} />
              {text === "" ? <Examples onPick={fromSentence} /> : null}
            </>
          }
        />
        <DiscoveryBrowse mode={mode} cat={cat} onPick={pickTile} onSentence={fromSentence} />
        <DiscoveryResultsLayout
          mode={mode}
          plan={plan}
          status={status}
          results={results}
          extra={extra}
          canReset={canReset}
          filtersOpen={filtersOpen}
          onFiltersOpenChange={setFiltersOpen}
          onChangeFilters={changeFilters}
          onReset={resetFilters}
          sort={sort}
          onChangeSort={changeSort}
          hasMore={search.hasMore}
          onBrowse={backToStart}
        />
      </main>
      <DiscoveryOverlays
        openName={openName}
        items={items}
        now={now}
        isSaved={repo => isSaved("repo", repo)}
        isComparing={picked}
        canCompare={canCompare}
        onClose={close}
        onNavigate={open}
        onSave={save}
        onCompare={toggleCompare}
        compare={compare}
        onRemoveCompare={name => setCompare(prev => prev.filter(repo => repo.fullName !== name))}
        onClearCompare={() => setCompare([])}
        compareOpen={compareOpen}
        onCompareOpenChange={setCompareOpen}
        onCompareRepo={name => {
          setCompareOpen(false)
          open(name)
        }}
        scrolled={scrolled}
      />
      <style dangerouslySetInnerHTML={{ __html: DC_CSS }} />
    </div>
  )
}
