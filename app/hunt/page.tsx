"use client"

import Link from "next/link"
import useSWR from "swr"
import { Dialog as DialogPrimitive } from "radix-ui"
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m, useReducedMotion } from "framer-motion"
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  type SetStateAction,
} from "react"
import {
  Accessibility,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  CircleHelp,
  Clock,
  Coins,
  Timer,
  Copy,
  Eye,
  FlaskConical,
  FolderGit2,
  Gauge,
  GitFork,
  GitMerge,
  GitPullRequest,
  Globe,
  GraduationCap,
  Info as InfoIcon,
  Languages,
  Layers,
  Lightbulb,
  Lock,
  MapPin,
  MessageSquare,
  MessagesSquare,
  Minus,
  Package,
  Palette,
  PenLine,
  Plus,
  Recycle,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  SmilePlus,
  SpellCheck,
  Star,
  Telescope,
  UserCheck,
  UserRound,
  Users,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { RequireAuth } from "@/components/auth/RequireAuth"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Card, CardContent } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { BookmarkButton } from "@/components/bookmarks/BookmarkButton"
import { cn } from "@/components/lib/utils"
import { ODDS_LABEL, bountyOf, claimGuide, describeWait, mergeTip, rateOf, type Bounty, type MergeRecord, type Odds } from "@/components/lib/hunt-signals"
import {
  TECHNOLOGIES as LANGUAGE_OPTIONS,
  CATEGORY_ORDER,
  POPULAR_VALUES,
  TECH_BY_VALUE,
  type TechOption as LanguageOption,
  filterTechnology,
  getRecentTechnologies,
  recordRecentTechnology,
} from "@/components/lib/technology-options"

// ────────────────────────────────────────────────────────────────────────────
// Brand · data · constants
// ────────────────────────────────────────────────────────────────────────────

const BRAND = "#a8ff3e"
const PAGE_SIZE = 10
const GENERIC_ERROR = "Couldn't load issues. Check your connection and try again."
const DEFAULT_PICKS = ["JavaScript"]
const MAX_PICKS = 6 // the server searches once per pick, so it enforces the same cap

interface Label {
  name: string
  color?: string
}

interface Issue {
  id: number
  html_url: string
  title: string
  repository_url: string
  created_at: string
  updated_at?: string
  comments: number
  reactions: Record<string, number>
  body?: string | null
  labels?: Label[]
  assignees?: { login: string }[]
  user?: { login: string } | null
  /** GitHub's relationship of the author to the repo: OWNER, MEMBER, COLLABORATOR, CONTRIBUTOR, NONE… */
  author_association?: string
  isLocked?: boolean
  isActiveRepo?: boolean
  /** The pick this issue was found under (e.g. "React", "Next.js", "JavaScript"), set by the server.
   *  It is what the row badge shows, so it is not always the repo's own language. */
  matchedLanguage?: string
  /** Repo's primary language, e.g. "Python" / "Vue". */
  language?: string
  /** ISO date of the repo's last merged PR. null when the server answered from its cache. */
  repoLastActivityAt?: string | null
  /** How this repo's recent pull requests from outside contributors ended. null when the server could not work it out; absent on older results. */
  repoMerge?: MergeRecord | null
}

interface FetchOptions {
  page?: number
  reset?: boolean
  picks?: string[]
  bounty?: boolean
  difficulty?: Difficulty
}

type ProposalSource = "ai" | "template"
/** Why the plain template is showing instead of an AI draft (the server says). */
type ProposalWhy = "timeout" | "unavailable" | "rejected"
/** One claiming comment. The template is there at once; while `waiting`, an AI draft may still replace it, never over text the person has edited. */
interface Proposal {
  text: string
  source: ProposalSource
  waiting: boolean
  edited: boolean
  why?: ProposalWhy
}

const DIFFICULTIES = ["easy", "medium", "hard", "extreme"] as const
type Difficulty = (typeof DIFFICULTIES)[number]
const DEFAULT_DIFFICULTY: Difficulty = "easy"

/** Difficulty is a dot plus the word, so colour is never the only cue. `rule` is the short form of the labels the server filters on. */
const DIFF: Record<Difficulty, { label: string; dot: string; rule: string }> = {
  easy: { label: "Easy", dot: "bg-emerald-400", rule: "good first issue · beginner" },
  medium: { label: "Medium", dot: "bg-amber-400", rule: "intermediate · medium" },
  hard: { label: "Hard", dot: "bg-rose-400", rule: "hard · advanced" },
  extreme: { label: "Extreme", dot: "bg-violet-400", rule: "expert · extreme" },
}

/**
 * The GitHub labels each level searches by. It is the same list, in the same order, as DIFFICULTY_LABEL_QUERY in the
 * issues route, so the page can tell which level one of a repo's own issues belongs to. Keep the two in step.
 */
const DIFFICULTY_LABELS: Record<Difficulty, readonly string[]> = {
  easy: ["good first issue", "good-first-issue", "first-timers-only", "beginner", "beginner-friendly", "starter", "easy", "low-hanging-fruit", "first contribution", "difficulty: easy", "difficulty/easy", "difficulty-easy"],
  medium: ["intermediate", "moderate", "medium", "difficulty: medium", "difficulty/medium", "difficulty-medium", "complexity: medium", "complexity/medium", "level: intermediate"],
  hard: ["hard", "difficult", "advanced", "complex", "challenging", "difficulty: hard", "difficulty/hard", "difficulty-hard", "complexity: high", "complexity/high", "level: advanced"],
  extreme: ["expert", "very hard", "extreme", "extremely difficult", "highly complex", "difficulty: extreme", "difficulty/extreme", "difficulty: expert", "difficulty/expert", "complexity: extreme", "complexity/very-high", "level: expert"],
}

const LABEL_LEVEL = new Map<string, Difficulty>(DIFFICULTIES.flatMap((d) => DIFFICULTY_LABELS[d].map((name): [string, Difficulty] => [name, d])))

/** The level a set of labels says an issue is. GitHub matches label names without caring about case, so this does too. When labels of two levels are on one issue, the harder one wins. */
const levelOfName = (name: string) => LABEL_LEVEL.get(name.trim().toLowerCase().replace(/\s+/g, " "))

function levelOfLabels(labels: readonly { name: string }[] | undefined): Difficulty | null {
  let best = -1
  for (const l of labels ?? []) {
    const level = levelOfName(l.name)
    if (level) best = Math.max(best, DIFFICULTIES.indexOf(level))
  }
  return best < 0 ? null : DIFFICULTIES[best]
}

/** The tabs under "Issues in this repo": the four levels, then everything that carries none of those labels. */
type RepoTab = Difficulty | "other"
const REPO_TABS: readonly RepoTab[] = [...DIFFICULTIES, "other"]

/** The bounty an issue states, worked out once per issue (the sort and every row ask for it). */
const bountyCache = new WeakMap<Issue, Bounty | null>()
function bountyFor(issue: Issue): Bounty | null {
  let hit = bountyCache.get(issue)
  if (hit === undefined) {
    hit = bountyOf(issue)
    bountyCache.set(issue, hit)
  }
  return hit
}

// Sorting reorders what is already loaded, it never refetches. Every key below comes with the search results.
type SortBy = "newest" | "updated" | "least-commented" | "most-commented" | "most-reactions" | "unassigned" | "best-odds" | "fastest-merge" | "bounty"
interface SortOption {
  value: SortBy
  label: string
  short: string
  hint: string
  icon: LucideIcon
}
const SORT_GROUPS: { label: string; options: SortOption[] }[] = [
  {
    label: "Freshness",
    options: [
      { value: "newest", label: "Newest first", short: "Newest", hint: "Most recently opened", icon: Clock },
      { value: "updated", label: "Recently active", short: "Active", hint: "Latest activity first", icon: RefreshCw },
    ],
  },
  {
    label: "Discussion",
    options: [
      { value: "least-commented", label: "Least commented", short: "Least commented", hint: "Quiet, uncontested issues", icon: MessageSquare },
      { value: "most-commented", label: "Most commented", short: "Most commented", hint: "Active conversation", icon: MessagesSquare },
      { value: "most-reactions", label: "Most reactions", short: "Most reactions", hint: "What the community wants", icon: SmilePlus },
    ],
  },
  {
    label: "Claiming",
    options: [{ value: "unassigned", label: "Unassigned first", short: "Unassigned first", hint: "Nobody is working on it yet", icon: UserCheck }],
  },
  {
    label: "Your chances",
    options: [
      { value: "best-odds", label: "Best merge odds", short: "Best odds", hint: "Outside PRs merged most often", icon: GitMerge },
      { value: "fastest-merge", label: "Fastest merge", short: "Fastest merge", hint: "Outside PRs merged soonest", icon: Timer },
      { value: "bounty", label: "Biggest bounty", short: "Biggest bounty", hint: "Largest stated amount first", icon: Coins },
    ],
  },
]
const SORT_OPTIONS = SORT_GROUPS.flatMap((g) => g.options)

const DEFAULT_SORT: SortBy[] = ["newest"]
/** Sorts that ask for opposite things of the same measure, so only one of each pair can be on. Every other pair can be combined. */
const SORT_CONFLICTS: SortBy[][] = [
  ["newest", "updated"],
  ["least-commented", "most-commented"],
]
const MAX_SORTS = 4

/** Turns one sort on or off. A sort that clashes with one already on replaces it, and the first pick replaces the untouched default. */
function toggleSort(current: SortBy[], key: SortBy): SortBy[] {
  if (current.includes(key)) {
    const rest = current.filter((k) => k !== key)
    return rest.length > 0 ? rest : DEFAULT_SORT
  }
  if (current.length === 1 && current[0] === "newest") return [key]
  const clash = SORT_CONFLICTS.find((pair) => pair[0] === key || pair[1] === key)
  const conflicting = new Set(clash ?? [])
  return [...current.filter((k) => !conflicting.has(k)), key].slice(-MAX_SORTS)
}

/** "?sort=most-reactions,best-odds" becomes a list of sorts. Unknown names and clashing pairs are dropped. */
function readSorts(raw: string | null): SortBy[] {
  const out: SortBy[] = [];
  const outSet = new Set<SortBy>()
  for (const part of (raw ?? "").slice(0, 200).split(",")) {
    const key = SORT_OPTIONS.find((o) => o.value === part.trim())?.value
    if (!key || outSet.has(key)) continue
    const conflict = SORT_CONFLICTS.find((pair) => pair[0] === key || pair[1] === key)
    if (conflict && conflict.some((sort) => outSet.has(sort))) continue
    out.push(key); outSet.add(key)
  }
  return out.length > 0 ? out.slice(0, MAX_SORTS) : DEFAULT_SORT
}

/**
 * Starting points: stacks people really combine. Every card runs exactly the picks listed, at Easy, and its text is
 * written from those picks (see startDesc), so it never promises more than the search does. Only a few are on screen
 * at a time (Shuffle deals a new set, one from each area first), and every pick is a label from the stack picker.
 */
type StartArea = "web" | "backend" | "data" | "mobile" | "systems" | "cloud" | "games"
const START_AREAS: StartArea[] = ["web", "backend", "data", "mobile", "systems", "cloud", "games"]
const DECK_SIZE = 8

const TEMPLATES: { key: string; title: string; picks: string[]; area: StartArea }[] = [
  // Frontend and full stack
  { key: "react", title: "React & Next.js", picks: ["React", "Next.js"], area: "web" },
  { key: "t3", title: "Next.js, Prisma & PostgreSQL", picks: ["Next.js", "Prisma", "PostgreSQL"], area: "web" },
  { key: "vue", title: "Vue & Nuxt", picks: ["Vue", "Nuxt"], area: "web" },
  { key: "svelte", title: "Svelte & SvelteKit", picks: ["Svelte", "SvelteKit"], area: "web" },
  { key: "react-tw", title: "React, TypeScript & Tailwind", picks: ["React", "TypeScript", "Tailwind CSS"], area: "web" },
  { key: "astro", title: "Astro & Tailwind", picks: ["Astro", "Tailwind CSS"], area: "web" },
  { key: "angular", title: "Angular & TypeScript", picks: ["Angular", "TypeScript"], area: "web" },
  { key: "shadcn", title: "shadcn/ui & Radix UI", picks: ["shadcn/ui", "Radix UI"], area: "web" },
  { key: "vite", title: "Vite & Vitest", picks: ["Vite", "Vitest"], area: "web" },
  { key: "jest", title: "Jest & Testing Library", picks: ["Jest", "Testing Library"], area: "web" },
  // Servers and APIs
  { key: "node", title: "Node.js & Express", picks: ["Node.js", "Express"], area: "backend" },
  { key: "nest", title: "NestJS & PostgreSQL", picks: ["NestJS", "PostgreSQL"], area: "backend" },
  { key: "python", title: "Python & Django", picks: ["Python", "Django"], area: "backend" },
  { key: "fastapi", title: "FastAPI & PostgreSQL", picks: ["FastAPI", "PostgreSQL"], area: "backend" },
  { key: "flask", title: "Flask & SQLite", picks: ["Flask", "SQLite"], area: "backend" },
  { key: "spring", title: "Spring Boot & Hibernate", picks: ["Spring Boot", "Hibernate"], area: "backend" },
  { key: "php", title: "PHP & Laravel", picks: ["PHP", "Laravel"], area: "backend" },
  { key: "ruby", title: "Ruby & Rails", picks: ["Ruby", "Ruby on Rails"], area: "backend" },
  { key: "phoenix", title: "Elixir & Phoenix", picks: ["Elixir", "Phoenix"], area: "backend" },
  { key: "dotnet", title: "C# & ASP.NET Core", picks: ["C#", "ASP.NET Core"], area: "backend" },
  { key: "mern", title: "Express, MongoDB & Mongoose", picks: ["Express", "MongoDB", "Mongoose"], area: "backend" },
  { key: "trpc", title: "TypeScript, tRPC & Prisma", picks: ["TypeScript", "tRPC", "Prisma"], area: "backend" },
  { key: "hono", title: "Hono & Cloudflare", picks: ["Hono", "Cloudflare"], area: "backend" },
  { key: "graphql", title: "GraphQL & Node.js", picks: ["GraphQL", "Node.js"], area: "backend" },
  // Data and AI
  { key: "pandas", title: "Pandas, NumPy & Jupyter", picks: ["Pandas", "NumPy", "Jupyter"], area: "data" },
  { key: "torch", title: "PyTorch & Hugging Face", picks: ["PyTorch", "Hugging Face"], area: "data" },
  { key: "langchain", title: "LangChain & OpenAI", picks: ["LangChain", "OpenAI"], area: "data" },
  { key: "llama", title: "LlamaIndex & Ollama", picks: ["LlamaIndex", "Ollama"], area: "data" },
  { key: "tf", title: "Python & TensorFlow", picks: ["Python", "TensorFlow"], area: "data" },
  { key: "plots", title: "NumPy & Matplotlib", picks: ["NumPy", "Matplotlib"], area: "data" },
  // Mobile
  { key: "expo", title: "React Native & Expo", picks: ["React Native", "Expo"], area: "mobile" },
  { key: "flutter", title: "Flutter & Dart", picks: ["Flutter", "Dart"], area: "mobile" },
  { key: "java", title: "Java & Android", picks: ["Java", "Android"], area: "mobile" },
  { key: "kotlin", title: "Kotlin & Android", picks: ["Kotlin", "Android"], area: "mobile" },
  { key: "swift", title: "Swift & iOS", picks: ["Swift", "iOS"], area: "mobile" },
  // Systems
  { key: "rust", title: "Rust", picks: ["Rust"], area: "systems" },
  { key: "tauri", title: "Rust & Tauri", picks: ["Rust", "Tauri"], area: "systems" },
  { key: "cpp", title: "C & C++", picks: ["C", "C++"], area: "systems" },
  { key: "zig", title: "Zig", picks: ["Zig"], area: "systems" },
  { key: "go", title: "Go", picks: ["Go"], area: "systems" },
  { key: "beam", title: "Elixir & Erlang", picks: ["Elixir", "Erlang"], area: "systems" },
  // Cloud and data stores
  { key: "godocker", title: "Go & Docker", picks: ["Go", "Docker"], area: "cloud" },
  { key: "k8s", title: "Docker & Kubernetes", picks: ["Docker", "Kubernetes"], area: "cloud" },
  { key: "iac", title: "Terraform & AWS", picks: ["Terraform", "AWS"], area: "cloud" },
  { key: "gok8s", title: "Go & Kubernetes", picks: ["Go", "Kubernetes"], area: "cloud" },
  { key: "cache", title: "Redis & PostgreSQL", picks: ["Redis", "PostgreSQL"], area: "cloud" },
  { key: "supabase", title: "Supabase & Next.js", picks: ["Supabase", "Next.js"], area: "cloud" },
  // Games
  { key: "godot", title: "Godot", picks: ["Godot"], area: "games" },
  { key: "unity", title: "Unity & C#", picks: ["Unity", "C#"], area: "games" },
  { key: "bevy", title: "Bevy & Rust", picks: ["Bevy", "Rust"], area: "games" },
  { key: "unreal", title: "Unreal Engine & C++", picks: ["Unreal Engine", "C++"], area: "games" },
]

/** Small, hand-picked set of well-known official orgs — powers the verified
 *  checkmark next to the repo name. A recognisability cue, not an ownership claim. */
const VERIFIED_REPOS = new Set([
  "facebook/react",
  "vercel/next.js",
  "vuejs/core",
  "vuejs/vue",
  "angular/angular",
  "nodejs/node",
  "expressjs/express",
  "prisma/prisma",
  "microsoft/typescript",
  "moby/moby",
  "docker/docker",
  "kubernetes/kubernetes",
  "spring-projects/spring-boot",
  "spring-projects/spring-framework",
  "vitejs/vite",
])

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

class ApiError extends Error {}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const h = Math.floor(diff / 3600000)
  if (h < 1) return "just now"
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d ago`
  const mo = Math.floor(d / 30)
  if (mo < 12) return `${mo}mo ago`
  const y = Math.floor(mo / 12)
  const remMo = mo % 12
  return remMo > 0 ? `${y}y ${remMo}mo ago` : `${y}y ago`
}
/** Compact form for tight inline spots: "8mo", "2y" — no "ago". */
function shortDuration(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const h = Math.floor(diff / 3600000)
  if (h < 1) return "now"
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d`
  const mo = Math.floor(d / 30)
  if (mo < 12) return `${mo}mo`
  return `${Math.floor(mo / 12)}y`
}
/** "https://api.github.com/repos/owner/name" becomes "owner/name". */
function repoName(url: string) {
  return url.replace(/^.*\/repos\//, "")
}
function splitRepo(full: string): [string, string] {
  const i = full.indexOf("/")
  return i === -1 ? ["", full] : [full.slice(0, i + 1), full.slice(i + 1)]
}
function formatExactDate(dateStr?: string) {
  if (!dateStr) return null
  return new Date(dateStr).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
}
function cssVars(vars: Record<string, string | number>) {
  return vars as unknown as CSSProperties
}
function hexToRgbTriplet(hex?: string, fallback = "168,255,62") {
  if (!hex) return fallback
  const raw = hex.trim().replace("#", "")
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback
  const n = parseInt(full, 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// Case-insensitive lookup so an issue's raw `language` string ("python",
// "Python", "PYTHON") always resolves to its logo. Built once, first match wins.
const LANGUAGE_LOOKUP = new Map<string, LanguageOption>()
for (const o of LANGUAGE_OPTIONS) {
  for (const k of [o.value, o.label.toLowerCase()]) {
    if (!LANGUAGE_LOOKUP.has(k)) LANGUAGE_LOOKUP.set(k, o)
  }
}
function findLanguageOption(lang?: string) {
  return lang ? LANGUAGE_LOOKUP.get(lang.toLowerCase()) : undefined
}

/**
 * What kind of work an issue asks for, as an icon you can read at a glance. The maintainers' own labels come first, the
 * title is the fallback. This only picks an icon and a sentence. It never affects search, sort or the level.
 */
interface IssueKind {
  id: string
  label: string
  /** One plain sentence on what the person who picks this issue would be doing. */
  wants: string
  Icon: LucideIcon
  /** Text colour for the icon. Colour is never the only cue: the shape and the word say the same thing. */
  tone: string
}
const KINDS: (IssueKind & { broad?: boolean; labels: RegExp; title: RegExp })[] = [
  { id: "security", label: "Security", wants: "Fix a security problem. Check the repo's security policy first.", Icon: ShieldAlert, tone: "text-red-300", labels: /^(security|vulnerability|cve)$/, title: /\b(security|vulnerab(?:le|ility|ilities)|cve-?\d*|xss|csrf|exploit)\b/ },
  { id: "typo", label: "Typo", wants: "Fix a typo or a wording slip.", Icon: SpellCheck, tone: "text-teal-300", labels: /^(typos?|spelling|grammar)$/, title: /\b(typos?|spelling|misspell(?:ed|ing|s)?|grammar)\b/ },
  { id: "i18n", label: "Translation", wants: "Add or improve a translation.", Icon: Languages, tone: "text-indigo-300", labels: /^(i18n|l10n|translations?|locali[sz]ation|intl)$/, title: /\b(i18n|l10n|translat(?:e|ed|ion|ions)|locali[sz](?:e|ation))\b/ },
  { id: "a11y", label: "Accessibility", wants: "Make it work for everyone, including keyboards and screen readers.", Icon: Accessibility, tone: "text-sky-300", labels: /^(a11y|accessibility)$/, title: /\b(a11y|accessib(?:le|ility)|screen ?readers?|aria)\b/ },
  { id: "docs", label: "Docs", wants: "Write or fix documentation.", Icon: BookOpen, tone: "text-blue-300", labels: /^(docs?|documentation|readme)$/, title: /\b(docs?|documentation|document(?:s|ed|ing)?|readme|changelog|tutorial|jsdoc)\b/ },
  { id: "tests", label: "Tests", wants: "Add or fix tests.", Icon: FlaskConical, tone: "text-violet-300", labels: /^(tests?|testing|flaky(?: tests?)?)$/, title: /\b(tests?|testing|coverage|flaky)\b/ },
  { id: "perf", label: "Performance", wants: "Make something faster or lighter.", Icon: Gauge, tone: "text-orange-300", labels: /^(perf|performance|slow)$/, title: /\b(perf(?:ormance)?|slow(?:er|ness)?|optimi[sz](?:e|ation)|memory leak|speed up|faster)\b/ },
  { id: "deps", label: "Dependencies", wants: "Update or swap a package.", Icon: Package, tone: "text-yellow-300", labels: /^(dependenc(?:y|ies)|deps)$/, title: /\b(dependenc(?:y|ies)|deps?|bump|upgrade)\b/ },
  { id: "build", label: "Build & CI", wants: "Fix the build, the tooling or the pipeline.", Icon: Wrench, tone: "text-slate-300", labels: /^(ci|build|builds|tooling|infra|infrastructure|github[- ]actions)$/, title: /\b(ci|builds?|pipeline|github actions|lint(?:ing)?|eslint|prettier|webpack|bundler|docker(?:file)?|makefile)\b/ },
  { id: "refactor", label: "Refactor", wants: "Tidy the code without changing what it does.", Icon: Recycle, tone: "text-cyan-300", labels: /^(refactor(?:ing)?|clean-?up|tech[- ]debt|chores?)$/, title: /\b(refactor(?:ing)?|clean ?up|rewrite|tidy|simplif(?:y|ication)|deprecat(?:e|ed|ion)|remove unused)\b/ },
  { id: "bug", broad: true, label: "Bug", wants: "Fix something that doesn't work.", Icon: Bug, tone: "text-rose-300", labels: /\bbugs?\b|^(regression|defect)$/, title: /\b(bugs?|fix(?:es|ed)?|crash(?:es|ed|ing)?|broken|regression|fail(?:s|ed|ing|ure)?|exception|wrong|incorrect|doesn'?t work|not working|cannot|can'?t|unable to)\b/ },
  { id: "feature", broad: true, label: "Feature", wants: "Add or extend a feature.", Icon: Lightbulb, tone: "text-amber-300", labels: /\b(feature|enhancement|improvement|proposal)\b/, title: /\b(feat(?:ure)?s?|implement|add(?:ing)?|improve|enhance(?:ment)?|allow|enable|introduce|support)\b/ },
  { id: "ui", broad: true, label: "UI", wants: "Change how something looks or lays out.", Icon: Palette, tone: "text-pink-300", labels: /^(ui|ux|ui\/ux|design|style|styling|css)$/, title: /\b(ui|ux|style|styling|css|design|layout|theme|dark mode|responsive|button|modal|icon)\b/ },
  { id: "question", broad: true, label: "Question", wants: "Answer a question or explain something.", Icon: CircleHelp, tone: "text-fuchsia-300", labels: /^(questions?|support|discussion|help)$/, title: /\?\s*$|\b(how (?:do|to|can|does)|question|why (?:does|is|do)|is it possible)\b/ },
]
const GENERIC_KIND: IssueKind = { id: "issue", label: "Issue", wants: "Read the description to see what is asked.", Icon: CircleDot, tone: "text-neutral-400" }

const SPECIFIC_KINDS = KINDS.filter((k) => !k.broad)
const BROAD_KINDS = KINDS.filter((k) => k.broad)

/**
 * The maintainers' labels are read first, then the title. A specific kind ("Docs", "Tests") is picked over a broad one
 * ("Bug", "Feature") because it says more: a "bug" label on "Typo in the README" is still a typo to fix.
 */
function issueKind(issue: { title: string; labels?: { name: string }[] }): IssueKind {
  const names = (issue.labels ?? []).map((l) => l.name.toLowerCase().replace(/^(?:type|kind|area|category)\s*[:/-]\s*/, "").trim())
  const title = issue.title.toLowerCase()
  const byLabel = (k: (typeof KINDS)[number]) => names.some((n) => k.labels.test(n))
  const byTitle = (k: (typeof KINDS)[number]) => k.title.test(title)
  return SPECIFIC_KINDS.find(byLabel) ?? SPECIFIC_KINDS.find(byTitle) ?? BROAD_KINDS.find(byLabel) ?? BROAD_KINDS.find(byTitle) ?? GENERIC_KIND
}

/** The kind's icon in a small tile. The word is there for screen readers and as a tooltip. */
function KindBadge({ kind, className, onClick }: { kind: IssueKind; className?: string; onClick?: () => void }) {
  const content = (<>
    <kind.Icon aria-hidden="true" className={cn("h-3 w-3", kind.tone)} strokeWidth={2.25} />
    <span className="sr-only">{kind.label}: </span>
  </>)
  const badgeClass = cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] transition-colors duration-200", className)
  return onClick ? (
    <button type="button" title={kind.label} onClick={onClick} className={badgeClass}>
      {content}
    </button>
  ) : (
    <span title={kind.label} className={badgeClass}>
      {content}
    </span>
  )
}

/** Animates a number toward `target` (ease-out). Snaps instantly under reduced m. */
function useCountUp(target: number, duration = 650) {
  const [value, setValue] = useState(0)
  const fromRef = useRef(0)
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const total = reduce ? 0 : duration
    const from = fromRef.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = total === 0 ? 1 : Math.min(1, (now - start) / total)
      const eased = 1 - Math.pow(1 - t, 3)
      const v = Math.round(from + (target - from) * eased)
      fromRef.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return value
}

/** Feeds the cursor position to `.hunt-spot` cards (CSS does the drawing — no re-render). */
function trackPointer(e: ReactPointerEvent<HTMLElement>) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty("--mx", `${e.clientX - r.left}px`)
  el.style.setProperty("--my", `${e.clientY - r.top}px`)
}


/** SSR-safe media query. The server snapshot is `false`, so the first paint matches the phone layout. */
function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    [query]
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

const COMPACT_FORMAT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
/** 1 234 → "1.2K". Small numbers stay exact. */
function compact(n: number) {
  return n < 1000 ? String(n) : COMPACT_FORMAT.format(n)
}

function issueNumber(url: string) {
  const m = /\/issues\/(\d+)/.exec(url)
  return m ? Number(m[1]) : null
}

/** Only http(s) URLs ever reach an href. Anything else (javascript:, data:, junk) becomes null. */
function safeUrl(url: string | null | undefined) {
  if (!url) return null
  try {
    const u = new URL(url.includes("://") ? url : `https://${url}`)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null
  } catch {
    return null
  }
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

function avatarUrl(login: string, px = 72) {
  return `https://github.com/${encodeURIComponent(login)}.png?size=${px}`
}

function clockTime(ms: number) {
  return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

function formatElapsed(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

/** GitHub's own language colours for the common ones; anything else gets a stable neutral. */
const LANG_COLORS: Record<string, string> = {
  JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Java: "#b07219", Go: "#00ADD8",
  Rust: "#dea584", C: "#555555", "C++": "#f34b7d", "C#": "#178600", PHP: "#4F5D95", Ruby: "#701516",
  Swift: "#F05138", Kotlin: "#A97BFF", Dart: "#00B4AB", Shell: "#89e051", HTML: "#e34c26",
  CSS: "#563d7c", SCSS: "#c6538c", Vue: "#41b883", Svelte: "#ff3e00", Lua: "#000080", Scala: "#c22d40",
  Elixir: "#6e4a7e", Haskell: "#5e5086", "Jupyter Notebook": "#DA5B0B", "Objective-C": "#438eff",
  R: "#198CE7", Perl: "#0298c3", Dockerfile: "#384d54", Makefile: "#427819", Nix: "#7e7eff",
  Zig: "#ec915c", Clojure: "#db5855", OCaml: "#ef7a08", PowerShell: "#012456", Assembly: "#6E4C13",
  CMake: "#DA3434", Cuda: "#3A4E3A", Starlark: "#76d275", MDX: "#fcb32c", Astro: "#ff5a03",
  Julia: "#a270ba", Erlang: "#B83998", "F#": "#b845fc", Batchfile: "#C1F12E", "Vim Script": "#199f4b",
}
const FALLBACK_LANG_COLORS = ["#8b95a5", "#6b7280", "#9ca3af", "#7c8798", "#a1a1aa"]
function langColor(name: string) {
  const known = LANG_COLORS[name]
  if (known) return known
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return FALLBACK_LANG_COLORS[h % FALLBACK_LANG_COLORS.length]
}

/** Whole days since an ISO timestamp, or null when it is missing or unreadable. */
function daysSince(iso: string | null | undefined) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : Math.floor((Date.now() - t) / 86_400_000)
}

/**
 * Turns an issue body (markdown/HTML) into a short plain-text teaser. It is shown as text, never as HTML.
 * Line breaks are kept (one per paragraph or heading) so "Steps to reproduce" does not run into the sentence before it.
 */
function plainExcerpt(body: string | null | undefined, max = 320) {
  if (!body) return null
  const text = body
    .replace(/\r/g, "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<https?:[^>]*>/g, " ")
    // Only real (lowercase) HTML tags: a component name like <Suspense> in the text is content, not markup.
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?\/?>/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s*/gm, "")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
    .replace(/\(\s*(?:see|cf\.?|via)?\s*\)/gi, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .replace(/ +([.,;:!?])/g, "$1")
    .trim()
  if (!text) return null
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, "")}…` : text
}

// Template text around the real description. A heading that comes first is skipped; one that comes after ends the summary.
const DESCRIPTION_HEADING = /^(?:describe the (?:bug|issue|problem)|(?:the )?task|goal|objective|what (?:needs to be done|to do)|(?:bug|issue|feature) (?:report|description|request)|description|summary|overview|(?:the )?problem|what (?:happened|is the (?:issue|bug|problem))\??|current (?:behaviou?r|state)|motivation|background|context|is your feature request related to a problem\??(?: please describe\.?)?)\s*:?$/i
const LATER_HEADING = /^(?:expected (?:behaviou?r|results?)|actual (?:behaviou?r|results?)|(?:steps )?to reproduce(?: the behaviou?r)?|how to reproduce|repro(?:duction)?(?: steps)?|steps|environment|system info|additional (?:context|info(?:rmation)?|details)|screenshots?|logs?|versions?|checklist|acceptance criteria|tasks?|todo|requirements|(?:proposed|possible|suggested) (?:solution|fix)|solution|describe the solution you.d like|describe alternatives you.ve considered|alternatives|hints?|notes?|resources|references)\s*:?$/i
// What a template says when nobody filled a field in, and the questions or ticked boxes that open an issue form.
const PLACEHOLDER = /^(?:a )?clear and concise description|^add any other context|^if applicable, add screenshots|^_?no response_?$|^n\/a$|^none$|^tbd$|^(?:go to|click on|scroll down to) ['"]?\.{3,}['"]?$|^see error$|\[e\.g\.|please complete the following information/i
const FORM_PREAMBLE = /^(?:is there an existing issue|i (?:have )?(?:already )?(?:searched|read|checked|confirm|agree|looked)|i['’]ve (?:searched|read|checked|looked)|before (?:you )?(?:submit|open|creat|post|fil)|thanks? (?:you )?for (?:taking|reporting|opening|filing)|prerequisites?|search terms)/i
const GREETING = /^(?:hi|hello|hey|hiya|greetings|good (?:morning|afternoon|evening))\b[\w\s,!.]{0,16}$/i

/**
 * What the issue is about, in a sentence or two: the first real paragraph of the description, without the template
 * headings and placeholder lines around it. It is the author's own text, never a rewrite. null when there is none.
 */
function issueSummary(body: string | null | undefined, max = 260): string | null {
  const text = plainExcerpt(body, 2000)
  if (!text) return null
  const kept: string[] = []
  let terse: string | null = null
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (line.length < 3 || PLACEHOLDER.test(line) || FORM_PREAMBLE.test(line) || GREETING.test(line) || DESCRIPTION_HEADING.test(line)) continue
    if (LATER_HEADING.test(line)) {
      if (kept.length > 0) break
      continue
    }
    // A short line with no full stop is a heading of some template we do not know ("Acceptance criteria").
    if ((line.length < 40 && line.endsWith(":")) || (line.length < 30 && !/[.!?]$/.test(line))) {
      if (kept.length > 0) break
      if (!line.endsWith(":")) terse ??= line
      continue
    }
    kept.push(line)
    // A long paragraph says it all, a short one often needs the line after it, and a colon means a list follows.
    if (line.length >= 80 || line.endsWith(":") || kept.length >= 2) break
  }
  const joined = (kept.length > 0 ? kept.join(" ") : (terse ?? "")).replace(/\s+/g, " ").replace(/:$/, "…").trim()
  if (!joined) return null
  if (joined.length <= max) return joined
  const cut = joined.slice(0, max)
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "))
  return stop > max * 0.5 ? cut.slice(0, stop + 1) : `${cut.replace(/\s+\S*$/, "")}…`
}

/** "SSRF guard re-resolves DNS" becomes "ssrf-guard-re-resolves-dns", for branch names. */
function slugify(text: string, max = 36) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "")
}

/** Which button just copied something, for 1.6 seconds. */
function useCopied() {
  const [key, setKey] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const copy = useCallback(async (k: string, text: string) => {
    if (!(await copyText(text))) return
    setKey(k)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setKey(null), 1600)
  }, [])
  return [key, copy] as const
}

/** What the person asking to claim an issue should know before posting, read straight from the search result. */
function claimSignals(issue: Issue) {
  const assignees = (issue.assignees ?? []).map((a) => a.login)
  const maintainer = ["OWNER", "MEMBER", "COLLABORATOR"].includes(issue.author_association ?? "")
  return { assignees, maintainer }
}

/** Brand colours of dark logos (Next.js, Express, Vercel...) vanish on a dark page, so those fall back to a light grey. */
function techColor(option?: { iconColor: string }) {
  const hex = option?.iconColor
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return "#a3a3a3"
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.12 ? "#d4d4d4" : hex
}

// ── The page in the address bar ──────────────────────────────────────────────
// Four things live in the URL: the search recipe (stack, level and two switches), how the results are sorted and narrowed,
// and the issue open in the details panel with the view you are on. Nothing about the person is ever in it, and
// everything read back is checked against fixed lists, so a hand-edited link can do no more than fill in the page.
// A link never starts a search by itself (that would spend someone's quota). It fills the form, and the only GitHub
// request a link can make is for the one issue it names.

interface Recipe {
  picks: string[]
  difficulty: Difficulty
  bounty: boolean
  active: boolean
}

/** The issue open in the details panel, as far as an address can say it. */
interface DrawerRef {
  repo: string
  number: number
  /** The guide, person or claim check on screen. null is the issue itself. */
  view: DrawerView | null
  /** The level tab picked under "Issues in this repo". null lets the panel choose. */
  tab: RepoTab | null
}

interface UrlState extends Recipe {
  sort: SortBy[]
  /** One stack the results are narrowed to. Always one of `picks`, and only with two or more. */
  only: string | null
  drawer: DrawerRef | null
}

const TECH_LABEL_BY_VALUE = new Map(LANGUAGE_OPTIONS.map((o): [string, string] => [o.value, o.label]))
const TECH_VALUE_BY_LABEL = new Map(LANGUAGE_OPTIONS.map((o): [string, string] => [o.label, o.value]))
const ISSUE_REF = /^([\w.-]{1,100})\/([\w.-]{1,100})\/(\d{1,9})$/

/** "?stack=nextjs,prisma&level=easy&sort=updated" becomes a page state. Anything unknown is dropped, so what comes back is always safe to use. */
function readUrl(search: string): UrlState {
  const q = new URLSearchParams(search)
  const stack = (q.get("stack") ?? "").slice(0, 300).split(",")
  const found = [...new Set(stack.map((v) => TECH_LABEL_BY_VALUE.get(v.trim().toLowerCase())).filter((l): l is string => !!l))].slice(0, MAX_PICKS)
  const picks = found.length > 0 ? found : DEFAULT_PICKS
  const only = TECH_LABEL_BY_VALUE.get((q.get("only") ?? "").trim().toLowerCase())
  const found2 = ISSUE_REF.exec((q.get("issue") ?? "").slice(0, 220))
  const ref = found2 && !/^\.+$/.test(found2[1]) && !/^\.+$/.test(found2[2]) ? found2 : null
  return {
    picks,
    difficulty: DIFFICULTIES.find((d) => d === q.get("level")) ?? DEFAULT_DIFFICULTY,
    bounty: q.get("bounty") === "1",
    active: q.get("active") === "1",
    sort: readSorts(q.get("sort")),
    only: only && picks.length > 1 && picks.includes(only) ? only : null,
    drawer: ref ? { repo: `${ref[1]}/${ref[2]}`, number: Number(ref[3]), view: parseView(q.get("view")), tab: REPO_TABS.find((t) => t === q.get("lv")) ?? null } : null,
  }
}

/** The recipe part of the query, without the "?". Anything left at its default is left out, so the plain page keeps its plain address. */
function recipeToSearch(r: Recipe) {
  const parts: string[] = []
  const values = r.picks.map((label) => TECH_VALUE_BY_LABEL.get(label)).filter((v): v is string => !!v)
  const isDefault = r.picks.length === DEFAULT_PICKS.length && r.picks.every((label, i) => label === DEFAULT_PICKS[i])
  if (values.length > 0 && !isDefault) parts.push(`stack=${values.join(",")}`)
  if (r.difficulty !== DEFAULT_DIFFICULTY) parts.push(`level=${r.difficulty}`)
  if (r.bounty) parts.push("bounty=1")
  if (r.active) parts.push("active=1")
  return parts.join("&")
}

/** The whole query for a page state, without the "?". */
function writeUrl(s: UrlState) {
  const parts = [recipeToSearch(s)].filter(Boolean)
  if (!sameList(s.sort, DEFAULT_SORT)) parts.push(`sort=${s.sort.join(",")}`)
  const only = s.only && s.picks.length > 1 ? TECH_VALUE_BY_LABEL.get(s.only) : undefined
  if (only) parts.push(`only=${only}`)
  if (s.drawer) {
    parts.push(`issue=${s.drawer.repo}/${s.drawer.number}`)
    const view = s.drawer.view ? viewParam(s.drawer.view) : null
    if (view) parts.push(`view=${view}`)
    if (s.drawer.tab) parts.push(`lv=${s.drawer.tab}`)
  }
  return parts.join("&")
}

// ────────────────────────────────────────────────────────────────────────────
// GitHub data for the details drawer
//
// Calls GitHub's public REST API straight from the browser, so there is no token
// and the limit is 60 requests/hour per IP. To stay inside it: the issue itself comes
// from the search result (no request), every section loads (and fails) on its own,
// results are cached for 10 minutes (memory + sessionStorage), identical in-flight
// requests are shared, the deeper views (comments, linked PRs, people, more issues)
// only load when opened, and after a rate-limit response nothing more is sent until
// the reset time. A server route holding a token would lift the cap.
// ────────────────────────────────────────────────────────────────────────────

type Part<T> =
  | { status: "loading" }
  | { status: "ok"; data: T }
  | { status: "empty" }
  | { status: "error"; reason: "rate" | "missing" | "network"; resetAt?: number }

interface RepoInfo {
  description: string | null
  stars: number
  forks: number
  watchers: number
  openIssues: number
  license: string | null
  topics: string[]
  homepage: string | null
  language: string | null
  pushedAt: string | null
  createdAt: string | null
  archived: boolean
  htmlUrl: string | null
}
interface IssueInfo {
  state: string
  author: string | null
  /** The author's relationship to the repo (OWNER, MEMBER, COLLABORATOR, CONTRIBUTOR, NONE...). */
  association: string | null
  assignees: string[]
  labels: { name: string; color: string }[]
}
interface LangShare {
  name: string
  pct: number
}
interface CommunityInfo {
  score: number | null
  contributing: boolean
  contributingUrl: string | null
  conduct: boolean
  issueTemplate: boolean
  prTemplate: boolean
}
interface CommentInfo {
  id: number
  login: string | null
  date: string | null
  text: string
  url: string | null
}
interface LinkedPr {
  number: number
  title: string
  state: "open" | "merged" | "closed"
  url: string | null
  author: string | null
}
interface UserInfo {
  login: string
  name: string | null
  bio: string | null
  company: string | null
  location: string | null
  followers: number
  repos: number
  since: string | null
  url: string | null
  isOrg: boolean
}

interface RepoDetails {
  repo: Part<RepoInfo>
  languages: Part<LangShare[]>
  community: Part<CommunityInfo>
  /** The repo's newest open issues (up to 100). The panel sorts them into level tabs. */
  issues: Part<Issue[]>
}

const LOADING: Part<never> = { status: "loading" }
const EMPTY: Part<never> = { status: "empty" }
const LOADING_DETAILS: RepoDetails = {
  repo: LOADING,
  languages: LOADING,
  community: LOADING,
  issues: LOADING,
}

// ── Parsers: untrusted JSON in, small typed objects out ──────────────────────

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v)
const asStr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null)
const asNum = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0)
const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const loginOf = (v: unknown): string | null => (isObj(v) ? asStr(v.login) : null)

function parseRepo(raw: unknown): RepoInfo | null {
  if (!isObj(raw)) return null
  const lic = isObj(raw.license) ? raw.license : null
  const spdx = lic ? asStr(lic.spdx_id) : null
  return {
    description: asStr(raw.description),
    stars: asNum(raw.stargazers_count),
    forks: asNum(raw.forks_count),
    watchers: asNum(raw.subscribers_count),
    openIssues: asNum(raw.open_issues_count),
    license: lic ? (spdx && spdx !== "NOASSERTION" ? spdx : (asStr(lic.name) ?? "Other")) : null,
    topics: asArr(raw.topics).filter((t): t is string => typeof t === "string").slice(0, 12),
    homepage: safeUrl(asStr(raw.homepage)),
    language: asStr(raw.language),
    pushedAt: asStr(raw.pushed_at),
    createdAt: asStr(raw.created_at),
    archived: raw.archived === true,
    htmlUrl: safeUrl(asStr(raw.html_url)),
  }
}

function parseLanguages(raw: unknown): LangShare[] {
  if (!isObj(raw)) return []
  const entries = Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0)
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0)
  if (!total) return []
  entries.sort((a, b) => b[1] - a[1])
  const top = entries.slice(0, 5).map(([name, bytes]) => ({ name, pct: (bytes / total) * 100 }))
  const rest = entries.slice(5).reduce((sum, [, bytes]) => sum + bytes, 0)
  return rest > 0 ? [...top, { name: "Other", pct: (rest / total) * 100 }] : top
}

function parseCommunity(raw: unknown): CommunityInfo | null {
  if (!isObj(raw)) return null
  const files = isObj(raw.files) ? raw.files : {}
  const has = (key: string) => isObj(files[key])
  const contributing = isObj(files.contributing) ? files.contributing : null
  return {
    score: typeof raw.health_percentage === "number" ? raw.health_percentage : null,
    contributing: has("contributing"),
    contributingUrl: contributing ? safeUrl(asStr(contributing.html_url)) : null,
    conduct: has("code_of_conduct") || has("code_of_conduct_file"),
    issueTemplate: has("issue_template"),
    prTemplate: has("pull_request_template"),
  }
}

/** Phrases that usually mean "I'd like to take this". A hint for the claim check, never a verdict. */
const CLAIM_PHRASE =
  /\b(can i (?:take|work|pick|try|have|help)|may i (?:take|work|pick|try)|i(?:'d| would) (?:like|love) to (?:work|take|pick|try|help|tackle)|i(?:'ll| will| can) (?:take|work on|pick|try|tackle|handle) (?:this|it)|assign (?:this|it)? ?(?:to )?me|working on (?:this|it)|i(?:'m| am) (?:on it|working on|taking)|let me (?:take|work|try)|take this)\b/i

function parseComments(raw: unknown): CommentInfo[] {
  return asArr(raw)
    .flatMap((c) => {
      if (!isObj(c)) return []
      const id = asNum(c.id)
      if (!id) return []
      return [
        {
          id,
          login: loginOf(c.user),
          date: asStr(c.created_at),
          text: plainExcerpt(asStr(c.body), 280) ?? "",
          url: safeUrl(asStr(c.html_url)),
        },
      ]
    })
    .slice(0, 30)
}

/** Pull requests that mention the issue, from its timeline. */
function parseTimeline(raw: unknown): LinkedPr[] {
  const seen = new Set<number>()
  return asArr(raw)
    .flatMap((e): LinkedPr[] => {
      if (!isObj(e) || e.event !== "cross-referenced" || !isObj(e.source)) return []
      const src = isObj(e.source.issue) ? e.source.issue : null
      if (!src || !isObj(src.pull_request)) return []
      const number = asNum(src.number)
      const title = asStr(src.title)
      if (!number || !title || seen.has(number)) return []
      seen.add(number)
      const state: LinkedPr["state"] = asStr(src.pull_request.merged_at) ? "merged" : src.state === "open" ? "open" : "closed"
      return [{ number, title: title.slice(0, 160), state, url: safeUrl(asStr(src.html_url)), author: loginOf(src.user) }]
    })
    .slice(0, 6)
}

function parseUser(raw: unknown): UserInfo | null {
  if (!isObj(raw)) return null
  const login = asStr(raw.login)
  if (!login) return null
  return {
    login,
    name: asStr(raw.name),
    bio: asStr(raw.bio)?.slice(0, 280) ?? null,
    company: asStr(raw.company),
    location: asStr(raw.location),
    followers: asNum(raw.followers),
    repos: asNum(raw.public_repos),
    since: asStr(raw.created_at),
    url: safeUrl(asStr(raw.html_url)),
    isOrg: raw.type === "Organization",
  }
}

/** One GitHub issue (a search result or a REST item) in the shape of a search result. Pull requests and unreadable items give null. */
function parseIssueItem(it: unknown): Issue | null {
  if (!isObj(it) || isObj(it.pull_request)) return null
  const id = asNum(it.id)
  const html = safeUrl(asStr(it.html_url))
  const title = asStr(it.title)
  const repo = asStr(it.repository_url)
  const created = asStr(it.created_at)
  if (!id || !html || !title || !repo || !created) return null
  const reactions: Record<string, number> = {}
  if (isObj(it.reactions)) for (const [k, v] of Object.entries(it.reactions)) if (typeof v === "number") reactions[k] = v
  return {
    id,
    html_url: html,
    title,
    repository_url: repo,
    created_at: created,
    updated_at: asStr(it.updated_at) ?? undefined,
    comments: asNum(it.comments),
    reactions,
    // A short plain-text teaser is all the panel needs, so a hundred issues stay small in the cache. It is long enough to get past a template's opening lines.
    body: plainExcerpt(asStr(it.body), 700),
    labels: asArr(it.labels).flatMap((l) => (isObj(l) && asStr(l.name) ? [{ name: String(l.name), color: asStr(l.color) ?? undefined }] : [])),
    assignees: asArr(it.assignees).flatMap((a) => {
      const login = loginOf(a)
      return login ? [{ login }] : []
    }),
    user: loginOf(it.user) ? { login: String(loginOf(it.user)) } : null,
    author_association: asStr(it.author_association) ?? undefined,
  }
}

/** A repo's open issues from the search API, in the same shape as the main results so the panel can switch to one. */
function parseRepoIssues(raw: unknown): Issue[] {
  if (!isObj(raw)) return []
  return asArr(raw.items).flatMap((it) => {
    const issue = parseIssueItem(it)
    return issue ? [issue] : []
  })
}

/** The one issue a link names. Closed issues and pull requests give null. */
function parseOpenIssue(raw: unknown): Issue | null {
  return isObj(raw) && raw.state === "open" ? parseIssueItem(raw) : null
}

/** The issue's own facts, read from the search result: no request, so the drawer shows them immediately. */
function issueInfoOf(issue: Issue): IssueInfo {
  return {
    state: "open",
    author: issue.user?.login ?? null,
    association: issue.author_association ?? null,
    assignees: (issue.assignees ?? []).map((a) => a.login),
    labels: (issue.labels ?? []).slice(0, 8).map((l) => ({
      name: l.name,
      color: l.color && /^[0-9a-fA-F]{6}$/.test(l.color) ? `#${l.color}` : "#8b95a5",
    })),
  }
}

// ── Fetch + cache ────────────────────────────────────────────────────────────

type GhResult<T> = { ok: true; data: T } | { ok: false; reason: "rate" | "missing" | "network"; resetAt?: number }

const GH_TTL = 10 * 60 * 1000
const ghMemory = new Map<string, { t: number; data: unknown }>()
const ghInflight = new Map<string, Promise<GhResult<unknown>>>()
let ghBlockedUntil = 0

function ghCacheGet(path: string): { data: unknown } | null {
  const now = Date.now()
  const mem = ghMemory.get(path)
  if (mem && now - mem.t < GH_TTL) return { data: mem.data }
  try {
    const raw = window.sessionStorage.getItem(`hunt:gh:${path}`)
    if (raw) {
      const stored = JSON.parse(raw) as { t?: unknown; data?: unknown }
      if (typeof stored.t === "number" && now - stored.t < GH_TTL) {
        ghMemory.set(path, { t: stored.t, data: stored.data ?? null })
        return { data: stored.data ?? null }
      }
    }
  } catch {
    // storage blocked or corrupt: the memory cache still works
  }
  return null
}

function ghCacheSet(path: string, data: unknown) {
  const entry = { t: Date.now(), data }
  ghMemory.set(path, entry)
  try {
    window.sessionStorage.setItem(`hunt:gh:${path}`, JSON.stringify(entry))
  } catch {
    // quota exceeded or storage blocked: ignore
  }
}

/** `tolerateMissing`: a 404/409/422 (no such issue, empty repo…) means "nothing there", not a failure. */
function ghGet<T>(path: string, parse: (raw: unknown) => T, tolerateMissing = false): Promise<GhResult<T | null>> {
  const cached = ghCacheGet(path)
  if (cached) return Promise.resolve({ ok: true, data: cached.data as T | null })
  if (ghBlockedUntil > Date.now()) return Promise.resolve({ ok: false, reason: "rate", resetAt: ghBlockedUntil })
  const pending = ghInflight.get(path)
  if (pending) return pending as Promise<GhResult<T | null>>

  const run = (async (): Promise<GhResult<T | null>> => {
    try {
      const res = await fetch(`https://api.github.com${path}`, { headers: { Accept: "application/vnd.github+json" } })
      if (res.status === 403 || res.status === 429) {
        const reset = Number(res.headers.get("x-ratelimit-reset"))
        const resetAt = reset > 0 ? reset * 1000 : undefined
        ghBlockedUntil = resetAt ?? Date.now() + 60_000
        return { ok: false, reason: "rate", resetAt }
      }
      if (res.status === 404 || res.status === 409 || res.status === 422 || res.status === 451) {
        if (tolerateMissing) {
          ghCacheSet(path, null)
          return { ok: true, data: null }
        }
        return { ok: false, reason: "missing" }
      }
      if (res.status === 204) {
        ghCacheSet(path, null)
        return { ok: true, data: null }
      }
      if (!res.ok) return { ok: false, reason: "network" }
      const data = parse(await res.json())
      ghCacheSet(path, data)
      return { ok: true, data }
    } catch {
      return { ok: false, reason: "network" }
    } finally {
      ghInflight.delete(path)
    }
  })()
  ghInflight.set(path, run)
  return run
}

function toPart<T>(r: GhResult<T | null>): Part<T> {
  if (!r.ok) return { status: "error", reason: r.reason, resetAt: r.resetAt }
  const d = r.data
  if (d === null || (Array.isArray(d) && d.length === 0)) return EMPTY
  return { status: "ok", data: d }
}

const GH_QUERY_OPTIONS = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  shouldRetryOnError: false,
} as const

/** One repo drawer section. A null key keeps the SWR request idle. */
function useRepoPart<T>(
  key: string | null,
  path: string,
  parse: (raw: unknown) => T | null,
  tolerateMissing = false,
): Part<T> {
  const { data } = useSWR<GhResult<T | null>>(
    key,
    () => ghGet(path, parse, tolerateMissing),
    GH_QUERY_OPTIONS,
  )
  return data ? toPart(data) : LOADING
}

/** Loads the repo-level drawer sections in parallel. SWR owns request lifecycle and per-key results. */
function useRepoDetails(repo: string | null) {
  const safeRepo = repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null
  const [nonce, setNonce] = useState(0)
  const base = safeRepo ? `/repos/${safeRepo}` : ""
  const key = safeRepo ? `${safeRepo}#${nonce}` : null
  const open = safeRepo ? encodeURIComponent(`repo:${safeRepo} is:issue is:open`) : null

  const repoPart = useRepoPart(key ? `${key}:repo` : null, base, parseRepo)
  const languagesPart = useRepoPart(key ? `${key}:languages` : null, `${base}/languages`, parseLanguages)
  const communityPart = useRepoPart(key ? `${key}:community` : null, `${base}/community/profile`, parseCommunity, true)
  const issuesPart = useRepoPart(
    key && open ? `${key}:issues` : null,
    open ? `/search/issues?q=${open}&sort=created&order=desc&per_page=100` : "",
    parseRepoIssues,
    true,
  )

  const details: RepoDetails = safeRepo
    ? { repo: repoPart, languages: languagesPart, community: communityPart, issues: issuesPart }
    : LOADING_DETAILS
  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { details, reload }
}

/** One on-demand query for a drill-down view. Pass `null` to stay idle. `parse` must be a module-level function. */
function useGhPart<T>(path: string | null, parse: (raw: unknown) => T | null, tolerateMissing = false) {
  const [nonce, setNonce] = useState(0)
  const key = path ? `${path}#${nonce}:${tolerateMissing ? 1 : 0}` : null
  const { data } = useSWR<GhResult<T | null>>(
    key,
    () => ghGet(path!, parse, tolerateMissing),
    GH_QUERY_OPTIONS,
  )

  const part: Part<T> = path ? (data ? toPart(data) : LOADING) : EMPTY
  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { part, reload }
}

// ────────────────────────────────────────────────────────────────────────────
// Page CSS: keyframes and the few things Tailwind utilities can't express
// ────────────────────────────────────────────────────────────────────────────

const HUNT_CSS = `
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap');
.oshunt-footer { display: none !important; }
/* JetBrains Mono is the site's only typeface. The body rule is for the menus and the drawer, which render outside .hunt-root. */
body { font-family: var(--os-mono, "JetBrains Mono", ui-monospace, monospace); }
/* Looks like 80% browser zoom at 100% on desktop. Heights and widths tied to the window are divided by the zoom so full-screen layouts still fill it. */
:root { --hz: 1; }
/* CSS zoom does not change media queries, so every breakpoint in this file is the usual one times 0.8 (sm 512, md 614, lg 819, xl 1024): at 80% the layout then switches at the same window widths as real 80% browser zoom. */
@media (min-width: 512px) { html { zoom: 0.8 !important; } :root { --hz: 0.8; } }
.hunt-root { font-family: var(--os-mono, "JetBrains Mono", ui-monospace, monospace); }
.hunt-root p, .hunt-dialog p, .hunt-sheet p { text-wrap: pretty; }

.hunt-sheet a[href*="/gitlense"] > svg:first-child { display: none; }
.hunt-sheet a[href*="/gitlense"]::before {
  content: "";
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  background: currentColor;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m10.065 12.493-6.18 1.318a.934.934 0 0 1-1.108-.702l-.537-2.15a1.07 1.07 0 0 1 .691-1.262l13.542-4.9a1.07 1.07 0 0 1 1.32.78l.537 2.15a.934.934 0 0 1-.702 1.108l-6.18 1.318'/%3E%3Cpath d='m13.56 11.747 4.332-.944'/%3E%3Cpath d='m16 21-3.105-6.9'/%3E%3Cpath d='M8 21l3.105-6.9'/%3E%3Cpath d='M12 3v4'/%3E%3Ccircle cx='12' cy='9' r='2'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m10.065 12.493-6.18 1.318a.934.934 0 0 1-1.108-.702l-.537-2.15a1.07 1.07 0 0 1 .691-1.262l13.542-4.9a1.07 1.07 0 0 1 1.32.78l.537 2.15a.934.934 0 0 1-.702 1.108l-6.18 1.318'/%3E%3Cpath d='m13.56 11.747 4.332-.944'/%3E%3Cpath d='m16 21-3.105-6.9'/%3E%3Cpath d='M8 21l3.105-6.9'/%3E%3Cpath d='M12 3v4'/%3E%3Ccircle cx='12' cy='9' r='2'/%3E%3C/svg%3E") center / contain no-repeat;
}

.hunt-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.14) transparent; }
.hunt-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.hunt-scroll::-webkit-scrollbar-track { background: transparent; }
.hunt-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border: 2px solid transparent; border-radius: 8px; background-clip: padding-box; }
.hunt-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.24); border: 2px solid transparent; background-clip: padding-box; }
.hunt-hide-scrollbar { scrollbar-width: none; }
.hunt-hide-scrollbar::-webkit-scrollbar { display: none; }

/* Repository facts and issue drawer breathing room */
.hunt-root [aria-label="Repository"] { }
.hunt-root .hunt-detail-facts { }
.hunt-root section.hunt-rise { padding-top: 1.75rem; padding-bottom: 1.75rem; }
.hunt-root section.hunt-rise > div:first-of-type { margin-bottom: 1rem; }
.hunt-root dl.divide-y > div { min-height: 52px; padding: 0.875rem 1rem; }
.hunt-root dl.divide-y dd { gap: 0.5rem 0.625rem; }
.hunt-root section.hunt-rise .grid.grid-cols-2 { gap: 0.75rem; }
.hunt-root section.hunt-rise .grid.grid-cols-2 > * { min-height: 78px; padding: 0.875rem 1rem; }
.hunt-root section.hunt-rise ul.flex.flex-wrap { gap: 0.5rem; }
.hunt-root section.hunt-rise ul.flex.flex-wrap > li { line-height: 1.5; }
.hunt-root section.hunt-rise > div.rounded-xl > div { padding-top: 1rem; padding-bottom: 1rem; }
.hunt-root section.hunt-rise > div.rounded-xl > div:nth-child(n+2) { margin-top: 0; }
.hunt-root .rounded-lg.border.border-white\/\[0\.08\] { }

@keyframes hunt-rise { from { opacity: 0; transform: translate3d(0, 14px, 0); } to { opacity: 1; transform: none; } }
@keyframes hunt-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes hunt-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes hunt-blur { from { opacity: 0; filter: blur(10px); transform: translate3d(0, 8px, 0); } to { opacity: 1; filter: blur(0); transform: none; } }
@keyframes hunt-shimmer { to { transform: translateX(100%); } }
@keyframes hunt-bar { 0% { transform: translateX(-100%); } 100% { transform: translateX(360%); } }
@keyframes hunt-pop { from { opacity: 0; transform: scale(.92); } to { opacity: 1; transform: scale(1); } }
@keyframes hunt-sweep { to { transform: rotate(360deg); } }
@keyframes hunt-in-right { from { opacity: 0; transform: translate3d(72px, 0, 0); } 35% { opacity: 1; } to { opacity: 1; transform: none; } }
@keyframes hunt-out-right { from { opacity: 1; transform: none; } to { opacity: 0; transform: translate3d(56px, 0, 0); } }
@keyframes hunt-in-bottom { from { opacity: 0; transform: translate3d(0, 72px, 0); } 35% { opacity: 1; } to { opacity: 1; transform: none; } }
@keyframes hunt-out-bottom { from { opacity: 1; transform: none; } to { opacity: 0; transform: translate3d(0, 56px, 0); } }
@keyframes hunt-deal-out { to { opacity: 0; transform: translate3d(0, -8px, 0) scale(.96); filter: blur(3px); } }
@keyframes hunt-pop-in { from { opacity: 0; transform: translate3d(0, 14px, 0) scale(.975); } to { opacity: 1; transform: none; } }
@keyframes hunt-pop-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translate3d(0, 10px, 0) scale(.98); } }
@keyframes hunt-view-fwd { from { opacity: 0; transform: translate3d(34px, 0, 0); filter: blur(3px); } to { opacity: 1; transform: none; filter: blur(0); } }
@keyframes hunt-view-back { from { opacity: 0; transform: translate3d(-34px, 0, 0); filter: blur(3px); } to { opacity: 1; transform: none; filter: blur(0); } }

.hunt-rise { animation: hunt-rise .6s cubic-bezier(.22,1,.36,1) var(--d, 0ms) backwards; }
.hunt-fade { animation: hunt-fade .25s ease-out backwards; }
.hunt-blur { animation: hunt-blur .8s cubic-bezier(.22,1,.36,1) var(--d, 0ms) backwards; }
.hunt-pop { animation: hunt-pop .34s cubic-bezier(.22,1,.36,1) backwards; }
.hunt-view-fwd { animation: hunt-view-fwd .46s cubic-bezier(.22,1,.36,1) backwards; }
.hunt-view-back { animation: hunt-view-back .46s cubic-bezier(.22,1,.36,1) backwards; }
.hunt-deal-out { animation: hunt-deal-out .2s cubic-bezier(.4,0,1,1) var(--d, 0ms) both; }
/* A logo tile tinted with its own brand colour (--tc is an r,g,b triplet), over the solid tile colour so overlapped tiles stay opaque. */
.hunt-tile { --tc: 168,255,62; background: linear-gradient(rgba(var(--tc), .14), rgba(var(--tc), .04)), #141414; border-color: rgba(var(--tc), .3); animation: hunt-pop .46s cubic-bezier(.22,1,.36,1) var(--td, 0ms) backwards; }
.hunt-skel { position: relative; overflow: hidden; background: rgba(255,255,255,.045); }
.hunt-skel::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.055), transparent); animation: hunt-shimmer 1.5s ease-in-out infinite; }
.hunt-bar { animation: hunt-bar 1.2s cubic-bezier(.4,0,.2,1) infinite; }

/* Cursor spotlight: CSS draws it from --mx/--my, so moving the mouse never re-renders anything. */
.hunt-spot { --mx: 50%; --my: 50%; --accent: 168,255,62; }
.hunt-spot::before, .hunt-spot::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; transition: opacity .35s ease; }
.hunt-spot::before { background: radial-gradient(360px circle at var(--mx) var(--my), rgba(var(--accent), .09), transparent 65%); }
.hunt-spot::after { padding: 1px; background: radial-gradient(260px circle at var(--mx) var(--my), rgba(var(--accent), .6), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; }
.hunt-spot:hover::before, .hunt-spot:hover::after { opacity: 1; }
.hunt-spot:has(:focus-visible)::before, .hunt-spot:has(:focus-visible)::after { opacity: 1; }

/* Viewfinder corners: four short L-shaped marks that close in on a card on hover or focus. */
.hunt-ticks { position: absolute; inset: 0; pointer-events: none; }
.hunt-ticks::before { content: ""; position: absolute; inset: 9px; opacity: .0; transition: opacity .3s ease, inset .3s cubic-bezier(.22,1,.36,1); --c: rgba(255,255,255,.5);
  background:
    linear-gradient(var(--c), var(--c)) 0 0 / 9px 1px no-repeat, linear-gradient(var(--c), var(--c)) 0 0 / 1px 9px no-repeat,
    linear-gradient(var(--c), var(--c)) 100% 0 / 9px 1px no-repeat, linear-gradient(var(--c), var(--c)) 100% 0 / 1px 9px no-repeat,
    linear-gradient(var(--c), var(--c)) 0 100% / 9px 1px no-repeat, linear-gradient(var(--c), var(--c)) 0 100% / 1px 9px no-repeat,
    linear-gradient(var(--c), var(--c)) 100% 100% / 9px 1px no-repeat, linear-gradient(var(--c), var(--c)) 100% 100% / 1px 9px no-repeat; }
.group:hover > .hunt-ticks::before { opacity: 1; inset: 5px; }
.group:has(:focus-visible) > .hunt-ticks::before { opacity: 1; inset: 5px; }

/* Faint dot grid that fades out downward. */
.hunt-dots { background-image: radial-gradient(circle at 1px 1px, rgba(255,255,255,.1) 1px, transparent 0); background-size: 24px 24px; -webkit-mask-image: linear-gradient(to bottom, #000 60px, transparent 82%); mask-image: linear-gradient(to bottom, #000 60px, transparent 82%); }

/* Radar scope: rings and cross-hair, a neutral sweep, and a few lime dots that stay still. All CSS, decorative only. */
.hunt-scope { position: relative; aspect-ratio: 1 / 1; border-radius: 9999px; border: 1px solid rgba(255,255,255,.1);
  -webkit-mask-image: radial-gradient(circle closest-side, #000 55%, transparent 100%); mask-image: radial-gradient(circle closest-side, #000 55%, transparent 100%);
  background:
    linear-gradient(rgba(255,255,255,.09), rgba(255,255,255,.09)) center / 1px 100% no-repeat,
    linear-gradient(rgba(255,255,255,.09), rgba(255,255,255,.09)) center / 100% 1px no-repeat,
    repeating-radial-gradient(circle closest-side at center, transparent 0, transparent calc(25% - 1px), rgba(255,255,255,.09) calc(25% - 1px), rgba(255,255,255,.09) 25%); }
.hunt-scope::before { content: ""; position: absolute; inset: 0; border-radius: 9999px; background: conic-gradient(from 0deg, transparent 0deg, transparent 300deg, rgba(255,255,255,.05) 335deg, rgba(255,255,255,.2) 359deg, rgba(255,255,255,.5) 360deg); animation: hunt-sweep 7s linear infinite; }
.hunt-blip { position: absolute; left: var(--x); top: var(--y); width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 9999px; background: #a8ff3e; opacity: .8; }

/* Drawers and sheets. Widths are forced because shadcn versions disagree on the default (w-3/4, min-[512px]:max-w-sm).
   Layering and the open/close motion are set here too, so they behave the same whatever the project's shadcn version
   or its navbar do: the panel and its backdrop sit above any sticky header (the avatar used to cover the close button). */
.hunt-filters-drawer { width: min(100vw, 420px) !important; max-width: none !important; }
.hunt-detail-drawer { width: min(100vw, 600px) !important; max-width: none !important; }
body:has(.hunt-sheet) [data-slot="sheet-overlay"] { z-index: 999 !important; background-color: rgba(3,3,3,.66) !important; -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); }
body:has(.hunt-sheet) [data-slot="sheet-overlay"][data-state="open"] { animation: hunt-fade .45s cubic-bezier(.22,1,.36,1) both !important; }
body:has(.hunt-sheet) [data-slot="sheet-overlay"][data-state="closed"] { animation: hunt-fade-out .3s ease-out both !important; }
.hunt-sheet[data-side="right"][data-state="open"] { animation: hunt-in-right .55s cubic-bezier(.22,1,.36,1) both !important; }
.hunt-sheet[data-side="right"][data-state="closed"] { animation: hunt-out-right .3s cubic-bezier(.4,0,.2,1) both !important; }
.hunt-sheet[data-side="bottom"][data-state="open"] { animation: hunt-in-bottom .55s cubic-bezier(.22,1,.36,1) both !important; }
.hunt-sheet[data-side="bottom"][data-state="closed"] { animation: hunt-out-bottom .3s cubic-bezier(.4,0,.2,1) both !important; }

/* Tailwind 4 resets buttons to the arrow cursor. Everything clickable here says so, including components this page does not own. */
.hunt-root :is(button, [role="switch"], [role="radio"], summary):not(:disabled), .hunt-sheet :is(button, [role="switch"], [role="radio"]):not(:disabled), .hunt-dialog button:not(:disabled) { cursor: pointer; }

/* The stack picker is its own dialog: full screen on phones, a centred panel from 640px. */
.hunt-overlay { position: fixed; inset: 0; z-index: 1000; background: rgba(3,3,3,.72); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); }
.hunt-overlay[data-state="open"] { animation: hunt-fade .25s ease-out both; }
.hunt-overlay[data-state="closed"] { animation: hunt-fade-out .2s ease-in both; }
.hunt-dialog { position: fixed; z-index: 1001; inset: 0; }
.hunt-dialog[data-state="open"] { animation: hunt-in-bottom .5s cubic-bezier(.22,1,.36,1) both; }
.hunt-dialog[data-state="closed"] { animation: hunt-out-bottom .22s ease-in both; }
@media (min-width: 512px) {
  .hunt-dialog { inset: 0; margin: auto; height: min(calc(88dvh / var(--hz)), 740px); width: min(calc(94vw / var(--hz)), 860px); }
  .hunt-dialog[data-state="open"] { animation-name: hunt-pop-in; }
  .hunt-dialog[data-state="closed"] { animation-name: hunt-pop-out; }
}

@media (prefers-reduced-motion: reduce) {
  .hunt-rise, .hunt-fade, .hunt-blur, .hunt-pop, .hunt-view-fwd, .hunt-view-back, .hunt-deal-out, .hunt-tile, .hunt-skel::after, .hunt-bar, .hunt-scope::before { animation: none !important; }
    .hunt-spot::before, .hunt-spot::after, .hunt-ticks::before { transition: none; }
  .hunt-root *, .hunt-root *::before, .hunt-root *::after, .hunt-sheet *, .hunt-dialog * { transition-duration: .01ms !important; }
  .hunt-sheet[data-side][data-state], .hunt-dialog[data-state], .hunt-overlay[data-state], body:has(.hunt-sheet) [data-slot="sheet-overlay"][data-state] { animation-duration: .01ms !important; }
}
`

// ────────────────────────────────────────────────────────────────────────────
// Tiny shared pieces
// ────────────────────────────────────────────────────────────────────────────

function HuntMark({ className }: { className?: string }) {
  return (
    <svg width="28" height="28" viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className}>
      <path d="M18 3 L31 10.5 V25.5 L18 33 L5 25.5 V10.5 Z" stroke={BRAND} strokeWidth="0.5" opacity="0.15" strokeDasharray="3 4" />
      <path d="M13 7 L7 10.5 L7 15" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23 7 L29 10.5 L29 15" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 29 L7 25.5 L7 21" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23 29 L29 25.5 L29 21" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 11 L25 18 L18 25 L11 18 Z" stroke={BRAND} strokeWidth="1.2" fill="rgba(168,255,62,0.06)" />
      <line x1="18" y1="2" x2="18" y2="7" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="18" y1="29" x2="18" y2="34" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="2" y1="18" x2="7" y2="18" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="29" y1="18" x2="34" y2="18" stroke={BRAND} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="18" cy="18" r="2.5" fill={BRAND} />
      <circle cx="18" cy="18" r="6.5" stroke={BRAND} strokeWidth="0.6" strokeDasharray="1 3" opacity="0.7" />
    </svg>
  )
}

function AlertIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
}

/** A span, so it is also valid inside <p> (the drawer description shows one while loading). */
function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={cn("hunt-skel block rounded-md", className)} style={style} />
}

/** Small mono caption used for every section in the filters and the details drawer. */
function SectionTitle({
  children,
  aside,
  as: Tag = "p",
  className,
}: {
  children: ReactNode
  aside?: ReactNode
  as?: "p" | "h3"
  className?: string
}) {
  return (
    <div className={cn("mb-2.5 flex min-h-[20px] items-center justify-between gap-3", className)}>
      <Tag className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{children}</Tag>
      {aside}
    </div>
  )
}

/** Primary action: the one control that carries the brand lime. */
const LIME_BTN =
  "h-10 gap-2 rounded-lg bg-[#a8ff3e] px-4 text-[13.5px] font-semibold text-neutral-950 hover:bg-[#bcff6a] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0b0b] active:scale-[0.98]"

/** The search buttons are the same lime as the primary action: one brand colour, no second green. */
const SEARCH_BTN = LIME_BTN

const OUTLINE_BTN =
  "h-10 gap-2 rounded-lg border-white/[0.12] bg-white/[0.03] px-4 text-[13.5px] font-medium text-neutral-100 hover:border-white/20 hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.98]"

/** Small bordered actions on a row (40px touch target on phones, 32px from lg). */
const ACTION_BTN =
  "inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.02] px-3 text-[12.5px] font-medium text-neutral-300 transition-[background-color,border-color,color,transform] duration-150 hover:border-white/20 hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.97] min-[819px]:h-8"

/** The close button every drawer and dialog shares: a visible 40px target in the same corner each time. */
const CLOSE_BTN =
  "inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-neutral-300 outline-none transition-[background-color,border-color,color,transform] duration-150 hover:border-white/25 hover:bg-white/[0.1] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.94]"

/** Square tile that holds one icon: used for rows, menu items and notices. */
function IconTile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-neutral-300", className)}
    >
      {children}
    </span>
  )
}

/** A technology's logo in its own colour (light grey when the brand colour is too dark for this page). */
function TechIcon({ option, className }: { option?: LanguageOption; className?: string }) {
  if (!option) return <FolderGit2 aria-hidden="true" className={cn("shrink-0 text-neutral-400", className)} strokeWidth={2} />
  return <option.icon aria-hidden="true" className={cn("shrink-0", className)} style={{ color: techColor(option) }} />
}

function Avatar({ login, size = 24, className }: { login: string | null; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-neutral-800 font-mono text-[10px] font-semibold uppercase text-neutral-300",
        className
      )}
      style={{ width: size, height: size }}
    >
      {(login ?? "?").slice(0, 1)}
      {login && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl(login, size * 2)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  )
}

/** External link that degrades to a plain box when the URL failed validation. */
function ExtLink({ href, className, children }: { href: string | null; className?: string; children: ReactNode }) {
  if (!href) return <div className={className}>{children}</div>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

const LINK_FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50"

function Dot({ tone }: { tone: "good" | "warn" | "bad" | "muted" }) {
  const color = { good: "bg-emerald-400", warn: "bg-amber-400", bad: "bg-rose-500", muted: "bg-neutral-500" }[tone]
  return <span aria-hidden="true" className={cn("h-[7px] w-[7px] shrink-0 rounded-full", color)} />
}

const CHIP_SOFT = "inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[12px] text-neutral-300"

// ── Motion: one curve and one spring, so everything on the page moves the same way ───────────────────────────────────

/** A fast start with a long, soft landing. Everything that appears uses it. */
const EASE = [0.22, 1, 0.36, 1] as const
/** For things that travel (a highlight, a re-ordered row): no overshoot, just a smooth settle. */
const SPRING = { type: "spring", stiffness: 380, damping: 40, mass: 0.9 } as const

/**
 * Fades and settles into place. Height is not animated, because that re-lays out the page on every frame; the rows below
 * still glide, since each row animates its own position.
 */
function Reveal({ children }: { children: ReactNode }) {
  return (
    <m.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE } }}
      exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
    >
      {children}
    </m.div>
  )
}

/** A level as a dot and a word, so colour is never the only cue. */
function LevelBadge({ level, className }: { level: Difficulty; className?: string }) {
  return (
    <span className={cn(CHIP_SOFT, "py-0.5 text-[11.5px]", className)}>
      <span aria-hidden="true" className={cn("h-[7px] w-[7px] shrink-0 rounded-full", DIFF[level].dot)} />
      {DIFF[level].label}
    </span>
  )
}

/** One name for "the stack an issue was found under", so a chip, a lane and a row badge always agree ("Next.js" and "nextjs" are the same stack). */
const stackKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9+#]/g, "")
const stackOf = (issue: Issue) => stackKey(issue.matchedLanguage || issue.language || "other")

/** The pill the stack chips and the level tabs share. The highlight behind the active one glides from pill to pill. */
const PILL =
  "relative inline-flex h-10 shrink-0 cursor-pointer items-center rounded-full border px-3.5 text-[13px] font-medium outline-none transition-[border-color,color] duration-200 focus-visible:ring-2 focus-visible:ring-white/50 disabled:cursor-not-allowed disabled:opacity-40 min-[819px]:h-8"
const PILL_ON = "border-transparent text-white"
const PILL_OFF = "border-white/[0.09] bg-white/[0.02] text-neutral-300 hover:border-white/20 hover:text-white"
const PILL_HIGHLIGHT = "absolute inset-0 rounded-full border border-white/25 bg-white/[0.1]"

/** Keeps the chosen pill of a sideways-scrolling row in view, so a choice that arrives by a link or Back is never hidden past the edge. */
function useRevealActive(key: string) {
  const ref = useRef<HTMLDivElement | null>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    const row = ref.current
    const pill = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !pill) return
    const r = row.getBoundingClientRect()
    const p = pill.getBoundingClientRect()
    if (p.left >= r.left + 4 && p.right <= r.right - 4) return
    row.scrollBy({ left: p.left - r.left - (r.width - p.width) / 2, behavior: reduce ? "auto" : "smooth" })
  }, [key, reduce])
  return ref
}

/** Narrows the results to one of the stacks you searched. It only filters what is already loaded, so it never searches again. */
function StackSwitch({ picks, counts, value, onChange }: { picks: string[]; counts: Record<string, number>; value: string | null; onChange: (v: string | null) => void }) {
  const id = useId()
  const rowRef = useRevealActive(value ?? "")
  const total = picks.reduce((sum, p) => sum + (counts[stackKey(p)] ?? 0), 0)
  const items: { key: string | null; label: string; n: number }[] = [{ key: null, label: "All stacks", n: total }, ...picks.map((p) => ({ key: p, label: p, n: counts[stackKey(p)] ?? 0 }))]
  return (
    <div ref={rowRef} role="group" aria-label="Show issues for one stack" className="hunt-hide-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 min-[512px]:mx-0 min-[512px]:px-0">
      {items.map((it) => {
        const active = it.key === value
        return (
          <button
            key={it.label}
            type="button"
            aria-pressed={active}
            disabled={it.n === 0 && !active}
            onClick={() => onChange(it.key)}
            className={cn(PILL, active ? PILL_ON : PILL_OFF)}
          >
            {active && <m.span layoutId={`${id}-stack`} transition={SPRING} aria-hidden="true" className={PILL_HIGHLIGHT} />}
            <span className="relative inline-flex items-center gap-1.5">
              {it.key && <TechIcon option={findLanguageOption(it.key)} className="h-3.5 w-3.5" />}
              {it.label}
              <span className="font-mono text-[11.5px] tabular-nums text-neutral-400">{it.n}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Controls: difficulty cards · switch rows
// ────────────────────────────────────────────────────────────────────────────

/** Radio group drawn as four cards. Each one says which GitHub labels it filters on, so nothing about it is a guess. The highlight glides from card to card. */
function DifficultyPicker({ value, onChange }: { value: Difficulty; onChange: (v: Difficulty) => void }) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const index = Math.max(0, DIFFICULTIES.indexOf(value))

  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(e.key)) return
    e.preventDefault()
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1
    const next = (index + dir + DIFFICULTIES.length) % DIFFICULTIES.length
    onChange(DIFFICULTIES[next])
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label="Difficulty" onKeyDown={onKeyDown} className="grid grid-cols-1 gap-1.5">
      {DIFFICULTIES.map((d, i) => {
        const active = d === value
        return (
          <button
            key={d}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(d)}
            className={cn(
              "relative w-full cursor-pointer rounded-lg border text-left outline-none transition-[background-color,border-color] duration-200 focus-visible:ring-2 focus-visible:ring-white/60",
              active ? "border-transparent" : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.045]"
            )}
          >
            {active && <m.span layoutId={`${id}-level`} transition={SPRING} aria-hidden="true" className="absolute inset-0 rounded-lg border border-white/30 bg-white/[0.07]" />}
            <span className="relative flex items-center gap-3 px-3 py-2.5">
              <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", DIFF[d].dot)} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium leading-tight text-neutral-100">{DIFF[d].label}</span>
                <span className="mt-0.5 block truncate font-mono text-[11.5px] text-neutral-400">labels: {DIFF[d].rule}</span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors duration-200",
                  active ? "border-transparent bg-neutral-100 text-neutral-900" : "border-white/25"
                )}
              >
                {active && <Check className="hunt-pop h-3 w-3" strokeWidth={3} />}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Settings-style list: one bordered group, rows divided by hairlines. */
function SwitchGroup({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">{children}</div>
}

/** Accessible on/off row (role=switch): icon, label and hint on the left, a neutral switch on the right. */
function SwitchRow({
  checked,
  onChange,
  icon: Icon,
  label,
  description,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  icon: LucideIcon
  label: string
  description: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left outline-none transition-colors duration-150 hover:bg-white/[0.035] focus-visible:bg-white/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50"
    >
      <IconTile className={cn("transition-colors duration-200", checked && "border-white/25 bg-white/[0.1] text-white")}>
        <Icon className="h-4 w-4" strokeWidth={2} />
      </IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium text-neutral-100">{label}</span>
        <span className="mt-0.5 block text-[12px] leading-snug text-neutral-400">{description}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "relative h-[22px] w-10 shrink-0 rounded-full border transition-colors duration-200",
          checked ? "border-transparent bg-neutral-100" : "border-white/25 bg-white/[0.06]"
        )}
      >
        <span
          className={cn(
            "absolute left-[2px] top-[2px] h-4 w-4 rounded-full transition-[transform,background-color] duration-200 ease-[cubic-bezier(.22,1,.36,1)]",
            checked ? "translate-x-[18px] bg-neutral-900" : "translate-x-0 bg-neutral-300"
          )}
        />
      </span>
    </button>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Stack picker: a wide dialog (full screen on phones) to find and pick up to six languages, frameworks and tools.
// ────────────────────────────────────────────────────────────────────────────

/** A language, framework or tool as a chip, with a remove button when it can be removed. */
function PickChip({ label, onRemove }: { label: string; onRemove?: () => void }) {
  const option = findLanguageOption(label)
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.06] py-0.5 pl-1.5 pr-0.5 text-[12.5px] font-medium text-neutral-100">
      <TechIcon option={option} className="h-3.5 w-3.5" />
      <span className="truncate">{label}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-neutral-400 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X className="h-3 w-3" strokeWidth={2.25} />
        </button>
      ) : (
        <span className="w-1.5" />
      )}
    </span>
  )
}

/** Languages first, because "I write Python" is how most people start. */
const PICKER_CATEGORIES = ["Programming Languages", ...CATEGORY_ORDER.filter((c) => c !== "Programming Languages")]
const CATEGORY_SHORT: Record<string, string> = { "Programming Languages": "Languages", "Game Development": "Games", "Data Science": "Data" }
const categoryName = (c: string) => CATEGORY_SHORT[c] ?? c

function StackTile({ option, selected, atLimit, onToggle }: { option: LanguageOption; selected: boolean; atLimit: boolean; onToggle: () => void }) {
  const blocked = atLimit && !selected
  return (
    <button
      type="button"
      data-tile=""
      aria-pressed={selected}
      disabled={blocked}
      onClick={onToggle}
      title={blocked ? `Limit of ${MAX_PICKS} reached. Remove one to add another.` : undefined}
      className={cn(
        "group/t flex min-h-[52px] w-full cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left outline-none transition-[background-color,border-color,transform] duration-150 focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40",
        selected ? "border-white/35 bg-white/[0.09]" : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
      )}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 bg-black/30">
        <TechIcon option={option} className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-neutral-100">{option.label}</span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
          selected ? "border-transparent bg-neutral-100 text-neutral-900" : "border-white/20 group-hover/t:border-white/40"
        )}
      >
        {selected ? (
          <Check className="hunt-pop h-3 w-3" strokeWidth={3} />
        ) : (
          <Plus className="h-3 w-3 text-neutral-400 opacity-0 transition-opacity group-hover/t:opacity-100" strokeWidth={2.25} />
        )}
      </span>
    </button>
  )
}

function PickerBody({ picks, onChange }: { picks: string[]; onChange: (next: string[]) => void }) {
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<string>("all")
  const [recent, setRecent] = useState<string[]>(() => getRecentTechnologies())
  const listRef = useRef<HTMLDivElement | null>(null)

  const q = query.trim()
  const atLimit = picks.length >= MAX_PICKS
  const isPicked = (o: LanguageOption) => picks.some((p) => p.toLowerCase() === o.label.toLowerCase())

  const results = useMemo(() => {
    if (!q) return []
    const needle = q.toLowerCase()
    const rank = (o: LanguageOption) =>
      o.label.toLowerCase() === needle || (o.aliases ?? []).some((a) => a.toLowerCase() === needle) ? 0 : o.label.toLowerCase().startsWith(needle) ? 1 : 2
    return LANGUAGE_OPTIONS.filter((o) => filterTechnology({ data: o }, q)).sort((a, b) => rank(a) - rank(b))
  }, [q])

  const sections = useMemo(() => {
    if (q) return [{ title: "Matches", options: results }]
    if (category !== "all") return [{ title: categoryName(category), options: LANGUAGE_OPTIONS.filter((o) => o.category === category) }]
    const list: { title: string; options: LanguageOption[] }[] = []
    const recents = recent.map((v) => TECH_BY_VALUE[v]).filter((o): o is LanguageOption => !!o)
    if (recents.length) list.push({ title: "Recently used", options: recents })
    list.push({ title: "Popular", options: POPULAR_VALUES.map((v) => TECH_BY_VALUE[v]).filter((o): o is LanguageOption => !!o) })
    for (const c of PICKER_CATEGORIES) list.push({ title: categoryName(c), options: LANGUAGE_OPTIONS.filter((o) => o.category === c) })
    return list
  }, [q, results, category, recent])

  function toggle(option: LanguageOption) {
    if (isPicked(option)) {
      onChange(picks.filter((p) => p.toLowerCase() !== option.label.toLowerCase()))
      return
    }
    if (atLimit) return
    onChange([...picks, option.label])
    setRecent(recordRecentTechnology(option.value))
  }

  /** Arrow keys move between tiles, so a keyboard user does not have to tab through 150 of them. */
  function onGridKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return
    const tiles = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-tile]:not(:disabled)"))
    const current = document.activeElement as HTMLElement | null
    const i = current ? tiles.indexOf(current as HTMLButtonElement) : -1
    if (i === -1 || !current) return
    e.preventDefault()
    const grid = current.parentElement
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 1
    const step: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: tiles.length - 1 }
    tiles[Math.max(0, Math.min(tiles.length - 1, step[e.key]))]?.focus()
  }

  return (
    <>
      <div className="flex shrink-0 items-start gap-3 px-4 pb-3 pt-4 min-[512px]:px-5 min-[512px]:pt-5">
        <span aria-hidden="true" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#090909] ring-1 ring-white/10">
          <HuntMark className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <DialogPrimitive.Title className="text-[18px] font-semibold leading-tight tracking-tight text-white">Choose your stack</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1 text-[12.5px] leading-snug text-neutral-400">
            Pick up to {MAX_PICKS}. A language finds repos written in it. A framework or tool finds issues that mention it.
          </DialogPrimitive.Description>
        </div>
        <DialogPrimitive.Close asChild>
          <button type="button" aria-label="Close stack picker" className={CLOSE_BTN}>
            <X className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
        </DialogPrimitive.Close>
      </div>

      <div className="shrink-0 space-y-2.5 border-b border-white/[0.07] px-4 pb-3 min-[512px]:px-5">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" strokeWidth={2} />
          <input
            data-picker-search=""
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) {
                e.preventDefault()
                toggle(results[0])
              } else if (e.key === "ArrowDown") {
                e.preventDefault()
                listRef.current?.querySelector<HTMLButtonElement>("[data-tile]:not(:disabled)")?.focus()
              }
            }}
            placeholder="Search: react, py, postgres, k8s..."
            aria-label="Search languages, frameworks and tools"
            // 16px on phones: iOS Safari zooms the page when a smaller field is focused.
            className="h-11 w-full rounded-lg border border-white/10 bg-white/[0.03] pl-10 pr-11 text-base text-neutral-100 outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-neutral-400 hover:border-white/20 focus:border-white/45 focus:ring-2 focus:ring-white/10 min-[512px]:text-[14px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-neutral-400 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>

        <div role="group" aria-label="Category" className="hunt-hide-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 min-[512px]:-mx-5 min-[512px]:px-5">
          {["all", ...PICKER_CATEGORIES].map((c) => {
            const active = !q && category === c
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setQuery("")
                  setCategory(c)
                  listRef.current?.scrollTo({ top: 0 })
                }}
                className={cn(
                  "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/60",
                  active ? "border-transparent bg-neutral-100 text-neutral-900" : "border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white"
                )}
              >
                {c === "all" ? "All" : categoryName(c)}
              </button>
            )
          })}
        </div>
      </div>

      <div ref={listRef} onKeyDown={onGridKeyDown} className="hunt-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 min-[512px]:px-5">
        <p role="status" className="sr-only">
          {q ? `${results.length} ${results.length === 1 ? "match" : "matches"}` : ""}
        </p>
        {q && results.length === 0 ? (
          <div className="mx-auto flex max-w-xs flex-col items-center px-2 py-14 text-center">
            <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-neutral-300">
              <Search className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </span>
            <p className="text-[15px] font-semibold text-neutral-100">Nothing matches &ldquo;{q}&rdquo;</p>
            <p className="mt-1 text-[13px] leading-relaxed text-neutral-400">Try the short name: js, ts, py, go, k8s or pg all work.</p>
          </div>
        ) : (
          sections.map((s) => (
            <section key={s.title} aria-label={s.title}>
              <h3 className="mb-2 mt-4 flex items-center justify-between font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                {s.title}
                <span className="tabular-nums">{s.options.length}</span>
              </h3>
              <div className="grid grid-cols-2 gap-2 min-[512px]:grid-cols-3 min-[614px]:grid-cols-4">
                {s.options.map((o) => (
                  <StackTile key={o.value} option={o} selected={isPicked(o)} atLimit={atLimit} onToggle={() => toggle(o)} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      <div className="shrink-0 border-t border-white/[0.07] bg-[#0b0b0b] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 min-[512px]:rounded-b-2xl min-[512px]:px-5 min-[512px]:pb-4">
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-1.5 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">
              <span>Selected</span>
              <span role="status" className="tabular-nums text-neutral-300">
                {picks.length} / {MAX_PICKS}
              </span>
              {atLimit && <span className="normal-case tracking-normal text-amber-300">Limit reached</span>}
              {picks.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="ml-auto cursor-pointer rounded text-[12px] normal-case tracking-normal text-neutral-300 underline-offset-4 outline-none hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  Clear all
                </button>
              )}
            </p>
            {picks.length === 0 ? (
              <p className="flex min-h-[32px] items-center text-[13px] text-neutral-400">Nothing selected yet.</p>
            ) : (
              <ul aria-label="Selected stack" className="flex flex-wrap gap-1.5">
                {picks.map((p) => (
                  <li key={p} className="max-w-full">
                    <PickChip label={p} onRemove={() => onChange(picks.filter((x) => x !== p))} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DialogPrimitive.Close asChild>
            <Button type="button" className={cn(LIME_BTN, "shrink-0")}>
              Done
            </Button>
          </DialogPrimitive.Close>
        </div>
      </div>
    </>
  )
}

function StackPicker({ open, onOpenChange, picks, onChange }: { open: boolean; onOpenChange: (open: boolean) => void; picks: string[]; onChange: (next: string[]) => void }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="hunt-overlay" />
        <DialogPrimitive.Content
          className="hunt-dialog hunt-root flex flex-col overflow-hidden bg-[#0b0b0b] text-neutral-200 outline-none min-[512px]:rounded-2xl min-[512px]:border min-[512px]:border-white/10 min-[512px]:shadow-[0_30px_80px_rgba(0,0,0,0.7)]"
          style={{ colorScheme: "dark" }}
          onOpenAutoFocus={(e) => {
            // Typing straight away is right on a desktop; on a phone the keyboard would cover half the list.
            e.preventDefault()
            const box = e.currentTarget as HTMLElement | null
            const search = box?.querySelector<HTMLInputElement>("[data-picker-search]")
            ;(window.matchMedia("(pointer: fine)").matches && search ? search : box)?.focus()
          }}
        >
          <PickerBody picks={picks} onChange={onChange} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Filters panel (desktop sidebar, tablet drawer and phone sheet share it)
// ────────────────────────────────────────────────────────────────────────────

/** The chosen stack as chips, plus the one button that opens the picker. */
function StackField({ picks, onChange, onOpenPicker }: { picks: string[]; onChange: (next: string[]) => void; onOpenPicker: () => void }) {
  return (
    <div>
      <SectionTitle aside={<span className="font-mono text-[11px] tabular-nums text-neutral-400">{picks.length} / {MAX_PICKS}</span>}>Stack</SectionTitle>
      <div className="rounded-lg border border-white/[0.1] bg-white/[0.02] p-2.5">
        {picks.length > 0 ? (
          <ul aria-label="Selected stack" className="mb-2.5 flex flex-wrap gap-1.5">
            {picks.map((p) => (
              <li key={p} className="max-w-full">
                <PickChip label={p} onRemove={() => onChange(picks.filter((x) => x !== p))} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-2.5 px-0.5 text-[13px] text-neutral-400">No stack yet. Add at least one to search.</p>
        )}
        <button
          type="button"
          onClick={onOpenPicker}
          aria-haspopup="dialog"
          className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-white/20 text-[13px] font-medium text-neutral-200 outline-none transition-colors hover:border-white/40 hover:bg-white/[0.04] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {picks.length > 0 ? <Plus className="h-4 w-4" strokeWidth={2} /> : <Search className="h-4 w-4" strokeWidth={2} />}
          {picks.length > 0 ? "Add or change stack" : "Choose your stack"}
        </button>
      </div>
      {picks.length === 0 ? (
        <p role="alert" className="mt-2 text-[12px] text-rose-400">
          Pick at least one stack to search.
        </p>
      ) : (
        <p className="mt-2 text-[12px] leading-snug text-neutral-400">A language finds repos written in it. A framework or tool finds issues that mention it.</p>
      )}
    </div>
  )
}

interface FiltersPanelProps {
  variant: "sidebar" | "sheet"
  picks: string[]
  setPicks: (v: string[]) => void
  onOpenPicker: () => void
  difficulty: Difficulty
  setDifficulty: (v: Difficulty) => void
  bountyOnly: boolean
  setBountyOnly: (v: boolean) => void
  activeOnly: boolean
  setActiveOnly: (v: boolean) => void
  loading: boolean
  onSearch: () => void
  onReset: () => void
  isDefault: boolean
}

function FiltersPanel(props: FiltersPanelProps) {
  const { variant, picks, setPicks, onOpenPicker, difficulty, setDifficulty, bountyOnly, setBountyOnly, activeOnly, setActiveOnly, loading, onSearch, onReset, isDefault } = props
  const canSearch = !loading && picks.length > 0

  return (
    <form
      className="flex min-h-0 w-full flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        if (canSearch) onSearch()
      }}
    >
      <div className={cn("hunt-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-8", variant === "sidebar" ? "pt-6" : "pt-5")}>
        {variant === "sidebar" && (
          <div className="mb-7">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#090909] ring-1 ring-white/10">
                <HuntMark className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <h1 className="text-[18px] font-semibold leading-tight tracking-tight text-white">Hunt Issues</h1>
                <p className="text-[12.5px] leading-snug text-neutral-400">Real bugs from real repos, matched to your stack</p>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2">
              <span className="text-[12px] font-medium text-neutral-300">Free</span>
              <Link
                href="/#support"
                className="inline-flex items-center gap-1 rounded text-[12px] font-semibold text-neutral-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
              >
                Support <ArrowUpRight className="h-3 w-3" strokeWidth={2} />
              </Link>
            </div>
          </div>
        )}

        <div className="space-y-6">
          <StackField picks={picks} onChange={setPicks} onOpenPicker={onOpenPicker} />

          <div>
            <SectionTitle>Difficulty</SectionTitle>
            <DifficultyPicker value={difficulty} onChange={setDifficulty} />
          </div>

          <div>
            <SectionTitle>Refine</SectionTitle>
            <SwitchGroup>
              <SwitchRow checked={bountyOnly} onChange={setBountyOnly} icon={Coins} label="Paid bounties" description="Only issues with a bounty attached" />
              <SwitchRow checked={activeOnly} onChange={setActiveOnly} icon={Zap} label="Active repos only" description="Hide repos with no recent merged PRs" />
            </SwitchGroup>
          </div>
        </div>
      </div>

      <div className="relative shrink-0 border-t border-white/[0.06] bg-[#0b0b0b] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        {/* soft fade so scrolled content slides under the pinned buttons instead of being sliced */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-[#0b0b0b] to-transparent" />
        <div className="flex items-center gap-2.5">
          <Button type="button" variant="outline" onClick={onReset} disabled={isDefault} className={cn(OUTLINE_BTN, "px-3.5")}>
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
            Reset
          </Button>
          <Button type="submit" disabled={!canSearch} aria-busy={loading} className={cn(SEARCH_BTN, "flex-1 disabled:opacity-60")}>
            {loading ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-950/25 border-t-neutral-950 motion-reduce:[animation-duration:3s]" />
                Searching…
              </>
            ) : (
              <>
                <Search className="h-4 w-4" strokeWidth={2.25} />
                Search issues
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Row-level pieces
// ────────────────────────────────────────────────────────────────────────────

/** Leading mark on every issue row: the repo owner's avatar, falling back to the tech logo. */
function RepoAvatar({ owner, option }: { owner: string; option?: LanguageOption }) {
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading")
  return (
    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-white/[0.04] transition-colors duration-200 group-hover/row:border-white/25">
      <TechIcon option={option} className="h-4 w-4" />
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl(owner, 72)}
          alt=""
          width={36}
          height={36}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setState("loaded")}
          onError={() => setState("failed")}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
            state === "loaded" ? "opacity-100" : "opacity-0"
          )}
        />
      )}
    </span>
  )
}

/** Repo health. Both states say so in words (never colour alone); only "inactive" gets a warning colour. */
function ActivityStatus({ issue }: { issue: Issue }) {
  const inactive = issue.isActiveRepo === false
  const since = issue.repoLastActivityAt
  const tip = inactive
    ? since
      ? `No merged PRs since ${formatExactDate(since)}`
      : "No merged PRs in the last 6+ months"
    : "Maintainers are merging code regularly"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* z-[1] lifts it above the row's click area so the tooltip can open on hover */}
        <span className={cn("relative z-[1] inline-flex shrink-0 items-center gap-1.5 text-[12px]", inactive ? "font-medium text-rose-300" : "text-neutral-400")}>
          <span aria-hidden="true" className={cn("h-[7px] w-[7px] shrink-0 rounded-full", inactive ? "bg-rose-500" : "bg-emerald-400")} />
          <span>{inactive ? `Inactive${since ? ` ${shortDuration(since)}` : ""}` : "Active"}</span>
          {/* the tooltip is hover-only, so screen readers get the same detail inline (and it isn't an extra tab stop on every row) */}
          <span className="sr-only">. {tip}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="border border-white/10 bg-[#1a1a1a] text-[12px] text-neutral-200 [&_svg]:bg-[#1a1a1a] [&_svg]:fill-[#1a1a1a]"
      >
        {tip}
      </TooltipContent>
    </Tooltip>
  )
}

// ── Merge record and bounty ──────────────────────────────────────────────────

const ODDS_UI: Record<Odds, { word: string; cell: string }> = {
  high: { word: "text-emerald-300", cell: "bg-emerald-400" },
  medium: { word: "text-amber-300", cell: "bg-amber-400" },
  low: { word: "text-rose-300", cell: "bg-rose-400" },
}

/** One bar per real pull request, oldest on the left. Coloured means merged, grey means closed without merging. */
function MergeStrip({ strip, mergedClass, size = "sm" }: { strip: readonly ("m" | "c")[]; mergedClass: string; size?: "sm" | "md" }) {
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[2px]">
      {strip.map((cell, i) => (
        <span key={i} className={cn("rounded-[1px]", size === "sm" ? "h-3 w-[4px]" : "h-4 w-[6px]", cell === "m" ? mergedClass : "bg-white/20")} />
      ))}
    </span>
  )
}

/**
 * The row signal: how this repository has treated pull requests from outside contributors. It is worked out from GitHub's
 * own pull request history, so the numbers sit in the tooltip and the drawer. Nothing shows when the server could not work it out.
 */
function MergeOdds({ record }: { record: MergeRecord | null | undefined }) {
  if (!record) return null
  const ui = record.odds ? ODDS_UI[record.odds] : null
  const tip = mergeTip(record)
  const heading = `Merge odds: ${record.odds ? ODDS_LABEL[record.odds] : "not enough history"}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* z-[1] lifts it above the row's click area so the tooltip can open on hover */}
        <span className="relative z-[1] inline-flex shrink-0 items-center gap-1.5 text-[12px] text-neutral-400">
          <GitMerge aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
          <MergeStrip strip={record.strip} mergedClass={ui?.cell ?? "bg-neutral-400"} />
          {record.odds && ui ? (
            <span className={cn("font-medium", ui.word)}>{ODDS_LABEL[record.odds]}</span>
          ) : (
            <span>{record.sample === 0 ? "No outside PRs" : "Few outside PRs"}</span>
          )}
          <span className="sr-only">. {heading}. {tip}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] border border-white/10 bg-[#1a1a1a] text-[12px] text-neutral-200 [&_svg]:bg-[#1a1a1a] [&_svg]:fill-[#1a1a1a]">
        <span className="font-medium text-neutral-50">{heading}</span>
        <br />
        {tip}
      </TooltipContent>
    </Tooltip>
  )
}

/** The value of the "Merge record" row in the issue drawer. */
function MergeRecordValue({ record }: { record: MergeRecord | null }) {
  if (record === null) return <span className="font-normal text-neutral-400">Not available right now</span>
  if (record.odds === null) {
    return (
      <>
        {record.sample > 0 && <MergeStrip strip={record.strip} mergedClass="bg-neutral-400" size="md" />}
        <span className="font-normal text-neutral-400">{record.sample === 0 ? "No outside pull requests lately" : `Only ${record.sample} outside pull request${record.sample === 1 ? "" : "s"} lately`}</span>
      </>
    )
  }
  const ui = ODDS_UI[record.odds]
  return (
    <>
      <MergeStrip strip={record.strip} mergedClass={ui.cell} size="md" />
      <span className={ui.word}>{ODDS_LABEL[record.odds]}</span>
      <span className="font-normal text-neutral-400">
        · {record.merged} of {record.sample} merged
      </span>
    </>
  )
}

/** The bounty an issue states, at the end of its title line: the amount as a figure with the platform under it. No box, no icon. */
function BountyTag({ bounty }: { bounty: Bounty | null }) {
  if (!bounty) return null
  const tip = bounty.amount
    ? `Bounty of ${bounty.amount}${bounty.via ? ` through ${bounty.via}` : ""}, as the issue states it. Open the issue to see how to claim it.`
    : "Marked as a bounty, but the amount is not stated here. Open the issue to find it."
  return (
    <span title={tip} className="relative z-[1] ml-auto flex shrink-0 flex-col items-end gap-1 pt-px text-right leading-none">
      {bounty.amount ? (
        <span aria-hidden="true" className="font-mono text-[15px] font-semibold tabular-nums text-[#a8ff3e]">
          {bounty.amount}
        </span>
      ) : (
        <span aria-hidden="true" className="font-mono text-[13px] font-semibold text-neutral-100">
          Bounty
        </span>
      )}
      <span aria-hidden="true" className="font-mono text-[11px] text-neutral-400">
        {bounty.amount ? (bounty.via ?? "bounty") : "amount not stated"}
      </span>
      <span className="sr-only">{bounty.amount ? `Bounty of ${bounty.amount}${bounty.via ? `, via ${bounty.via}` : ""}` : "Bounty, amount not stated"}</span>
    </span>
  )
}

/** Shown on a row when somebody already has the issue: the quickest way to avoid a wasted claim. */
function AssignedBadge({ assignees }: { assignees: string[] }) {
  if (assignees.length === 0) return null
  const who = `${assignees[0]}${assignees.length > 1 ? ` +${assignees.length - 1}` : ""}`
  return (
    <span title={`Assigned to ${assignees.join(", ")}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-400/25 bg-amber-400/[0.07] px-1.5 py-0.5 text-[11.5px] font-medium text-amber-200">
      <UserCheck aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
      Assigned
      <span className="sr-only"> to {who}</span>
    </span>
  )
}

/** The explanatory sentence follows the state of the draft, not the text in the editor. */
function proposalNote(proposal: Proposal) {
  const { source, waiting, why, edited } = proposal
  if (waiting) return "This template is ready to use. An AI draft replaces it unless you edit the text first."
  if (source === "ai") return "Drafted from the issue text only. It claims no experience, so add your own before posting."
  if (why === "timeout") return "The AI was slow, so this is a plain template that claims no experience. Regenerate to try again."
  if (why === "rejected") return "The AI draft wasn't safe to paste, so this is a plain template that claims no experience."
  if (why === "unavailable") return "The AI draft wasn't available, so this is a plain template that claims no experience."
  if (edited) return "You edited the text, so the AI draft was not used. Regenerate to try again."
  return "A plain template that claims no experience."
}

function ProposalPanelHeading({ proposal, number, onRegenerate }: {
  proposal: Proposal; number: number | null; onRegenerate: () => void
}) {
  const { source, waiting } = proposal
  const title = waiting ? "A plain template is in the box. An AI draft is on its way." : source === "template" ? "The AI draft wasn't used, so this is a plain template." : "Drafted from this issue's text"
  const label = waiting ? "Improving with AI" : source === "ai" ? "AI draft" : "Template"
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] bg-white/[0.025] py-1.5 pl-3 pr-1.5">
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] font-medium text-neutral-200">
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <PenLine className="h-3.5 w-3.5 shrink-0 text-neutral-400" strokeWidth={2} />
          <span>Claim comment{number !== null && <span className="font-mono text-neutral-400"> #{number}</span>}</span>
        </span>
        <span title={title} className="inline-flex shrink-0 items-center gap-1.5 rounded border border-white/10 px-1.5 py-px text-[11px] font-normal text-neutral-400">
          {waiting && <RotateCcw aria-hidden="true" className="h-3 w-3 animate-spin motion-reduce:[animation-duration:3s]" strokeWidth={2.25} />}
          {label}
        </span>
      </span>
      <button type="button" onClick={onRegenerate} disabled={waiting} className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium text-neutral-300 transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 disabled:pointer-events-none disabled:opacity-50 min-[819px]:h-7">
        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />Regenerate
      </button>
    </div>
  )
}

function ProposalPreflight({ issue, assignees, maintainer, onLearn, onComments }: {
  issue: Issue; assignees: string[]; maintainer: boolean; onLearn: (trigger: HTMLElement) => void; onComments: (trigger: HTMLElement) => void
}) {
  return (
    <ul aria-label="Before you comment" className="flex flex-wrap gap-1.5 border-b border-white/[0.06] px-3 py-2.5">
      <li className={CHIP_SOFT}>
        <Dot tone={assignees.length ? "warn" : "good"} />
        {assignees.length ? `Assigned to ${assignees[0]}${assignees.length > 1 ? ` +${assignees.length - 1}` : ""}` : "Unassigned, open to claim"}
      </li>
      {issue.isActiveRepo !== undefined && <li className={CHIP_SOFT}><Dot tone={issue.isActiveRepo ? "good" : "bad"} />{issue.isActiveRepo ? "Repo is active" : "Repo looks inactive"}</li>}
      <li>
        <button type="button" onClick={(e) => onComments(e.currentTarget)} aria-haspopup="dialog" title="Read the comments before you claim it" className={cn(CHIP_SOFT, "relative cursor-pointer outline-none transition-colors after:absolute after:-inset-2 after:content-[''] hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50")}>
          <Dot tone="muted" />{issue.comments} {issue.comments === 1 ? "comment" : "comments"}<ChevronRight aria-hidden="true" className="h-3 w-3" strokeWidth={2.25} />
        </button>
      </li>
      {maintainer && <li className={CHIP_SOFT}><Dot tone="good" />Opened by a maintainer</li>}
      <li className="ml-auto">
        <button type="button" onClick={(e) => onLearn(e.currentTarget)} aria-label="What these mean: how to claim an issue" className={cn(CHIP_SOFT, "relative cursor-pointer border-dashed outline-none transition-colors after:absolute after:-inset-2 after:content-[''] hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50")}>
          <InfoIcon aria-hidden="true" className="h-3 w-3" strokeWidth={2.25} />What these mean
        </button>
      </li>
    </ul>
  )
}

function ProposalCopyActions({ copied, onCopy, issue }: { copied: boolean; onCopy: () => void; issue: Issue }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onCopy} className={cn(ACTION_BTN, copied && "border-white/25 bg-white/[0.09] text-white")}>
        {copied ? <><Check className="h-3.5 w-3.5" strokeWidth={2.25} /> Copied</> : <><Copy className="h-3.5 w-3.5" strokeWidth={2} /> Copy</>}
      </button>
      <a href={issue.html_url} target="_blank" rel="noopener noreferrer" onClick={onCopy} className={cn(ACTION_BTN, "border-transparent bg-[#a8ff3e] font-semibold text-neutral-950 hover:border-transparent hover:bg-[#bcff6a] hover:text-neutral-950")}>
        Copy and open issue <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.25} /><span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  )
}

function ProposalNote({ proposal, assigneeCount }: { proposal: Proposal; assigneeCount: number }) {
  return <><p className="mt-2.5 px-1 text-[12px] leading-snug text-neutral-400">{proposalNote(proposal)}{assigneeCount > 0 && !proposal.waiting && " Someone is assigned, so the draft asks if they are still on it."}</p><span role="status" className="sr-only">{proposal.waiting ? "Improving the draft with AI" : proposal.source === "ai" ? "AI draft ready" : ""}</span></>
}

/** The claiming comment, laid out like GitHub's own comment box. */
function ProposalPanel({ issue, proposal, copied, onChange, onCopy, onRegenerate, onLearn, onComments }: {
  issue: Issue; proposal: Proposal; copied: boolean; onChange: (v: string) => void; onCopy: () => void; onRegenerate: () => void;
  onLearn: (trigger: HTMLElement) => void; onComments: (trigger: HTMLElement) => void
}) {
  const { text } = proposal
  const areaRef = useRef<HTMLTextAreaElement | null>(null)
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const fit = () => { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight + 2, 360)}px` }
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [text])
  const { assignees, maintainer } = claimSignals(issue)
  const number = issueNumber(issue.html_url)
  return (
    <div id={`proposal-${issue.id}`} className="scroll-mb-28 scroll-mt-24 border-t border-white/[0.05] bg-white/[0.015] px-4 py-4 min-[512px]:px-5 min-[614px]:pl-[4.75rem]">
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0a0a0a] transition-[border-color,box-shadow] duration-150 focus-within:border-white/40 focus-within:ring-2 focus-within:ring-white/10">
        <ProposalPanelHeading proposal={proposal} number={number} onRegenerate={onRegenerate} />
        <ProposalPreflight issue={issue} assignees={assignees} maintainer={maintainer} onLearn={onLearn} onComments={onComments} />
        <textarea ref={areaRef} value={text} onChange={(e) => onChange(e.target.value)} aria-label={`Claiming comment for ${issue.title}`} rows={4} className="block min-h-[104px] w-full resize-none overflow-y-auto bg-transparent px-3.5 py-3 font-mono text-base leading-relaxed text-neutral-200 outline-none min-[512px]:text-[13px]" />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/[0.07] bg-white/[0.025] px-3 py-2">
          <span className="text-[12px] tabular-nums text-neutral-400">{text.length} characters</span>
          <ProposalCopyActions copied={copied} onCopy={onCopy} issue={issue} />
        </div>
      </div>
      <ProposalNote proposal={proposal} assigneeCount={assignees.length} />
    </div>
  )
}

interface IssueRowProps {
  /** Lets <AnimatePresence mode="popLayout"> take the row out of the flow while it fades. */
  ref?: Ref<HTMLLIElement>
  issue: Issue
  index: number
  showLanguage: boolean
  copied: boolean
  proposalOpen: boolean
  onOpenDetails: (issue: Issue, trigger: HTMLElement) => void
  /** Opens the details panel on the comments (the Claim check). */
  onOpenComments: (issue: Issue, trigger: HTMLElement) => void
  onCopyRepo: () => void
  onToggleProposal: () => void
  children?: ReactNode
}

function IssueRow({
  ref, issue, index, showLanguage, copied, proposalOpen,
  onOpenDetails, onOpenComments, onCopyRepo, onToggleProposal, children,
}: IssueRowProps) {
  const rowLangOpt = findLanguageOption(issue.matchedLanguage || issue.language)
  const langOpt = showLanguage ? rowLangOpt : undefined
  const repoFull = repoName(issue.repository_url)
  const [owner, name] = splitRepo(repoFull)
  const isVerified = VERIFIED_REPOS.has(repoFull.toLowerCase())
  const kind = issueKind(issue)
  const locked = !!issue.isLocked
  const bounty = bountyFor(issue)
  const commentWord = issue.comments === 1 ? "comment" : "comments"
  const { assignees } = claimSignals(issue)
  const titleButton = useRef<HTMLButtonElement>(null)

  return (
    <m.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: 0.6, ease: EASE, delay: Math.min(index % PAGE_SIZE, 9) * 0.035, layout: SPRING }}
      className="relative"
    >
      <div
        // `inert` keeps a locked (blurred, aria-hidden) row out of the tab order in every React version
        ref={(el) => {
          if (!el) return
          if (locked) el.setAttribute("inert", "")
          else el.removeAttribute("inert")
        }}
        className={cn(
          "group/row relative flex flex-wrap items-start gap-x-3.5 gap-y-3 px-4 py-4 transition-colors duration-150 min-[512px]:px-5 min-[614px]:flex-nowrap min-[614px]:items-center min-[614px]:gap-x-4",
          locked ? "pointer-events-none select-none opacity-60 blur-[3px]" : "hover:bg-white/[0.03]"
        )}
        aria-hidden={locked || undefined}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-0.5 origin-center scale-y-0 bg-white/70 transition-transform duration-200 ease-out group-hover/row:scale-y-100"
        />
        <span aria-hidden="true" className="hidden w-5 shrink-0 text-right font-mono text-[11px] tabular-nums text-[#8a8a8a] min-[819px]:block">
          {String(index + 1).padStart(2, "0")}
        </span>

        <RepoAvatar owner={owner.replace(/\/$/, "")} option={rowLangOpt} />

        <div className="min-w-0 flex-1 basis-[calc(100%-50px)] min-[614px]:basis-0">
          <p className="mb-1.5 flex min-w-0 items-start gap-2 text-[15px] font-medium leading-snug tracking-tight text-neutral-100">
            {/* Above the stretched button so the tooltip shows; a click on it still opens the details. */}
            <KindBadge
              kind={kind}
              onClick={() => titleButton.current && onOpenDetails(issue, titleButton.current)}
              className="relative z-[1] mt-px cursor-pointer group-hover/row:border-white/20"
            />
            {/* Opens the details drawer. The ::after stretches this button over the whole row; the actions sit above it. */}
            <button
              ref={titleButton}
              type="button"
              onClick={(e) => onOpenDetails(issue, e.currentTarget)}
              aria-haspopup="dialog"
              title={issue.title}
              className="block min-w-0 cursor-pointer rounded-sm text-left outline-none transition-colors duration-150 after:absolute after:inset-0 hover:text-white focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-white/50"
            >
              <span className="line-clamp-2">{issue.title}</span>
              <span className="sr-only"> (view details)</span>
            </button>
            <BountyTag bounty={bounty} />
          </p>

          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-neutral-400">
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
              <span className="min-w-0 truncate font-mono text-[12px]">
                <span className="text-neutral-400">{owner}</span>
                <span className="text-neutral-200">{name}</span>
              </span>
              {isVerified && (
                <span title="Official repository" className="inline-flex shrink-0">
                  <BadgeCheck strokeWidth={2} className="h-3.5 w-3.5 text-[#a8ff3e]" />
                  <span className="sr-only">Official repository</span>
                </span>
              )}
            </span>

            {langOpt && (
              <span
                title={langOpt.label}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[11.5px] font-medium text-neutral-300"
              >
                <TechIcon option={langOpt} className="h-3 w-3" />
                {langOpt.label}
              </span>
            )}

            <ActivityStatus issue={issue} />
            <MergeOdds record={issue.repoMerge} />
            <AssignedBadge assignees={assignees} />

            {/* The count opens the comments. It sits above the button that stretches over the row, and its tap area is a little larger than it looks. */}
            <button
              type="button"
              onClick={(e) => onOpenComments(issue, e.currentTarget)}
              aria-haspopup="dialog"
              title={issue.comments > 0 ? `Read the ${issue.comments} ${commentWord}` : "No comments yet. See if a pull request covers it"}
              className="relative z-[1] -mx-1.5 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 tabular-nums outline-none transition-colors after:absolute after:-inset-x-1.5 after:-inset-y-2 after:content-[''] hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
            >
              <MessageSquare aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
              {issue.comments}
              <span className="sr-only"> {commentWord}, open them</span>
            </button>

            <time dateTime={issue.created_at} className="shrink-0 font-mono text-[11.5px] tabular-nums text-neutral-400">
              {timeAgo(issue.created_at)}
            </time>
          </div>
        </div>

        <div className="relative z-[1] flex w-full items-center gap-2 pl-[50px] min-[614px]:ml-auto min-[614px]:w-auto min-[614px]:shrink-0 min-[614px]:gap-1.5 min-[614px]:pl-0">
          <button
            type="button"
            onClick={onToggleProposal}
            aria-expanded={proposalOpen}
            aria-controls={`proposal-${issue.id}`}
            title="Draft a comment to claim this issue"
            className={cn(ACTION_BTN, proposalOpen && "border-white/25 bg-white/[0.09] text-white")}
          >
            <PenLine className="h-3.5 w-3.5" strokeWidth={2} />
            Proposal
          </button>

          <button
            type="button"
            onClick={onCopyRepo}
            title="Copy repo link"
            aria-label={copied ? "Repo link copied" : "Copy repo link"}
            className={cn(ACTION_BTN, "ml-auto w-10 px-0 min-[614px]:ml-0 min-[819px]:w-8", copied && "border-white/25 bg-white/[0.09] text-white")}
          >
            {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.25} /> : <Copy className="h-3.5 w-3.5" strokeWidth={2} />}
          </button>

          <BookmarkButton kind="issue" item={issue} subject={issue.title} variant="icon" size="sm" />
        </div>
      </div>

      {locked && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 px-4 backdrop-blur-[2px]">
          <Link
            href="/#support"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#a8ff3e] px-4 text-[13px] font-semibold text-neutral-950 transition-[background-color,transform] duration-150 hover:bg-[#bcff6a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0b0b] active:scale-[0.97]"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
            Support OSHunt to view this bounty
          </Link>
        </div>
      )}

      <AnimatePresence initial={false}>{children}</AnimatePresence>
    </m.li>
  )
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <li
      aria-hidden="true"
      className="flex items-start gap-3.5 px-4 py-4 min-[512px]:px-5 min-[614px]:items-center min-[614px]:gap-4"
      style={{ opacity: Math.max(0.3, 1 - i * 0.1) }}
    >
      <Skeleton className="hidden h-3 w-5 min-[819px]:block" />
      <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <Skeleton className="h-4" style={{ width: `${56 + ((i * 17) % 32)}%` }} />
        <Skeleton className="h-3 w-[38%]" />
      </div>
      <div className="hidden items-center gap-1.5 min-[614px]:flex">
        <Skeleton className="h-10 w-[104px] rounded-lg min-[819px]:h-8" />
        <Skeleton className="h-10 w-10 rounded-lg min-[819px]:h-8 min-[819px]:w-8" />
        <Skeleton className="h-8 w-8 rounded-lg" />
      </div>
    </li>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Starting points: the deck that Shuffle deals
// ────────────────────────────────────────────────────────────────────────────
// The first deal is random, so it must not be part of the server HTML (it would never match what the browser deals).
// The deck therefore lives in a tiny external store: the server and the first hydration pass see "no deck yet" and draw
// placeholders, and the browser deals right after. The deal itself is a pure function of a seed.

type Template = (typeof TEMPLATES)[number]

interface Deck {
  /** Counts the deals. A new deal remounts the cards, which is what replays their entrance. */
  run: number
  /** True while the old cards are leaving. The next deal replaces them. */
  leaving: boolean
  cards: Template[]
}

/** Small seeded generator (mulberry32): the same seed always deals the same cards. */
function seededRandom(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Deals `size` cards. Every area comes up once before any area comes up twice, so a deal is a mix (web, servers, data,
 * mobile...) and never eight versions of the same thing. Cards in `seen` go to the back of their area, so Shuffle shows
 * new combinations until an area runs out of them.
 */
function dealDeck(seed: number, size: number, seen: ReadonlySet<string>): Template[] {
  const next = seededRandom(seed)
  function mixed<T>(list: readonly T[]): T[] {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  const piles = mixed(START_AREAS).map((area) => {
    const all = TEMPLATES.filter((t) => t.area === area)
    return [...mixed(all.filter((t) => !seen.has(t.key))), ...mixed(all.filter((t) => seen.has(t.key)))]
  })
  const picked: Template[] = []
  for (let round = 0; picked.length < size && round < TEMPLATES.length; round++) {
    for (const pile of piles) if (picked.length < size && pile[round]) picked.push(pile[round])
  }
  return mixed(picked)
}

const randomSeed = () => Math.floor(Math.random() * 4294967296)

let currentDeck: Deck | null = null
const deckListeners = new Set<() => void>()

function publishDeck(next: Deck) {
  currentDeck = next
  deckListeners.forEach((notify) => notify())
}
function subscribeDeck(notify: () => void) {
  deckListeners.add(notify)
  return () => {
    deckListeners.delete(notify)
  }
}
/** The browser's deck: dealt once, on first use, so every page load starts with a different one. */
function getDeck(): Deck {
  return (currentDeck ??= { run: 0, leaving: false, cards: dealDeck(randomSeed(), DECK_SIZE, new Set()) })
}
const getServerDeck = (): Deck | null => null

/** Old cards leave, then a new set (none of the ones just shown, while the area has others) comes in. */
function shuffleDeck() {
  const cur = getDeck()
  if (cur.leaving) return
  const deal = () => publishDeck({ run: cur.run + 1, leaving: false, cards: dealDeck(randomSeed(), DECK_SIZE, new Set(cur.cards.map((c) => c.key))) })
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return deal()
  publishDeck({ ...cur, leaving: true })
  window.setTimeout(deal, 330)
}

function joinList(items: string[], word: "and" | "or") {
  return items.length < 3 ? items.join(` ${word} `) : `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`
}

/** What a card really runs, in the picker's own words: a language finds repos written in it, anything else finds issues that mention it. */
function startDesc(picks: string[]) {
  const langs = picks.filter((p) => findLanguageOption(p)?.category === "Programming Languages")
  const langSet = new Set(langs)
  const tools = picks.filter((p) => !langSet.has(p))
  const where = langs.length ? `in ${joinList(langs, "and")} repos` : ""
  const what = tools.length ? `${langs.length ? "plus issues " : ""}that mention ${joinList(tools, "or")}` : ""
  return `Good first issues ${where}${where && what ? ", " : ""}${what}.`
}

// ────────────────────────────────────────────────────────────────────────────
// Landing · starting points · empty and error states · live search progress
// ────────────────────────────────────────────────────────────────────────────

/**
 * A starting point runs exactly the picks it lists, at Easy. The text under the title is written from those picks and
 * the footer repeats them, so the card never promises more than the search does. Each logo sits on a tile tinted with
 * its own brand colour, and those colours draw a thin line along the top edge, so a stack is recognised before it is read.
 */
function TemplateCard({ t, index, leaving, onRun }: { t: Template; index: number; leaving: boolean; onRun: (t: Template) => void }) {
  const picks = t.picks.map((label) => {
    const option = findLanguageOption(label)
    return { label, option, rgb: hexToRgbTriplet(techColor(option)) }
  })
  const stops = picks.slice(0, 3).map((p) => `rgba(${p.rgb},.9)`)
  return (
    <li className={cn("h-full", leaving ? "hunt-deal-out" : "hunt-rise")} style={cssVars({ "--d": `${index * (leaving ? 22 : 45)}ms` })}>
      <Card
        onPointerMove={trackPointer}
        className="hunt-spot group relative h-full gap-0 overflow-hidden rounded-xl border-white/[0.08] bg-[#0d0d0d] p-0 shadow-none transition-[transform,border-color] duration-300 ease-out hover:-translate-y-0.5 hover:border-white/[0.18] has-[:focus-visible]:border-white/30 active:translate-y-0 active:scale-[0.99]"
        style={cssVars({ "--accent": picks[0].rgb })}
      >
        <span aria-hidden="true" className="hunt-ticks" />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px opacity-60 transition-opacity duration-300 group-hover:opacity-100"
          style={{ backgroundImage: `linear-gradient(90deg, ${stops.join(", ")}${stops.length === 1 ? ", transparent" : ""})` }}
        />
        <CardContent className="relative z-10 flex h-full flex-col p-4 min-[512px]:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span aria-hidden="true" className="flex -space-x-2">
              {picks.slice(0, 3).map((p, i) => (
                <span
                  key={p.label}
                  className="hunt-tile flex h-9 w-9 items-center justify-center rounded-lg border transition-transform duration-300 group-hover:-translate-y-px"
                  style={cssVars({ "--tc": p.rgb, "--td": `${index * 45 + 140 + i * 90}ms` })}
                >
                  <TechIcon option={p.option} className="h-[18px] w-[18px]" />
                </span>
              ))}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11.5px] font-medium text-neutral-300">
              <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", DIFF.easy.dot)} />
              Easy
            </span>
          </div>

          <h3 className="text-[15px] font-semibold tracking-tight text-neutral-100">
            {/* The ::after stretches this native button over the whole card, so the entire card is the click target. */}
            <button
              type="button"
              onClick={() => onRun(t)}
              aria-describedby={`start-${t.key}`}
              className="cursor-pointer rounded-sm text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-white/60"
            >
              {t.title}
              <span className="sr-only">, runs a search now</span>
            </button>
          </h3>
          <p id={`start-${t.key}`} className="mt-1 text-[13px] leading-relaxed text-neutral-400">
            {startDesc(t.picks)}
          </p>

          <div className="mt-auto flex items-end justify-between gap-3 pt-5">
            {/* Wraps instead of cutting with an ellipsis: this line is the exact list of stacks the card searches. */}
            <span className="min-w-0 font-mono text-[11px] font-medium uppercase leading-snug tracking-wider text-neutral-400">{t.picks.join(" + ")}</span>
            <ArrowUpRight
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-neutral-500 transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-neutral-200"
            />
          </div>
        </CardContent>
      </Card>
    </li>
  )
}

/** The starting points and the Shuffle button. The deck comes from a small store (see K0_deck), so it is dealt in the browser only. */
function StartingPoints({ onRun }: { onRun: (t: Template) => void }) {
  const deck = useSyncExternalStore<Deck | null>(subscribeDeck, getDeck, getServerDeck)
  // The icon turns half a turn when the cards start to leave and the other half when new ones arrive.
  const turn = (deck?.run ?? 0) * 360 + (deck?.leaving ? 180 : 0)
  return (
    <section aria-labelledby="hunt-starts" className="mt-14 min-[512px]:mt-16">
      <SectionTitle
        as="h3"
        aside={
          <div className="flex items-center gap-3">
            <span className="hidden text-[12px] text-neutral-400 min-[614px]:inline">One click runs the search · {TEMPLATES.length} combinations</span>
            <button type="button" onClick={shuffleDeck} disabled={!deck} className={cn(ACTION_BTN, "gap-2 disabled:opacity-60")}>
              <Shuffle
                aria-hidden="true"
                className="h-4 w-4 transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{ transform: `rotate(${turn}deg)` }}
                strokeWidth={2}
              />
              Shuffle
              <span className="sr-only"> starting points</span>
            </button>
          </div>
        }
      >
        <span id="hunt-starts">Starting points</span>
      </SectionTitle>
      <ul key={deck?.run ?? -1} className="grid grid-cols-1 gap-3 min-[512px]:grid-cols-2 min-[512px]:gap-4 min-[1024px]:grid-cols-4">
        {deck
          ? deck.cards.map((t, i) => <TemplateCard key={t.key} t={t} index={i} leaving={deck.leaving} onRun={onRun} />)
          : Array.from({ length: DECK_SIZE }, (_, i) => <li key={i} aria-hidden="true" className="hunt-skel h-[176px] rounded-xl border border-white/[0.06]" />)}
      </ul>
      <p role="status" className="sr-only">
        {deck && deck.run > 0 && !deck.leaving ? `New starting points: ${deck.cards.slice(0, 3).map((c) => c.title).join(", ")} and ${deck.cards.length - 3} more.` : ""}
      </p>
    </section>
  )
}

const HOW_STEPS = [
  { icon: Layers, title: "Pick your stacks", text: "Add a language or a framework. Each stack is searched on its own, so one busy stack can't crowd out the others. Use the chips above the results to view one at a time." },
  { icon: Gauge, title: "Choose how hard", text: "Difficulty comes from the issue's real GitHub labels, like good first issue or advanced. Change it any time in the filters." },
  { icon: ShieldCheck, title: "Every repo is checked", text: "Active means a pull request was merged in the last 6 months." },
  { icon: PenLine, title: "Claim it with confidence", text: "Open an issue to see who's on it and whether someone already asked, then draft a short comment. Your filters stay in the link, so sharing works." },
] as const

/** What a search does, step by step. The chips are live: the first row is your own stack, the second marks your own level. */
function HowItWorks({ picks, difficulty }: { picks: string[]; difficulty: Difficulty }) {
  const chip = cn(CHIP_SOFT, "font-mono text-[12px]")
  const tags = [
    <>
      {picks.slice(0, 3).map((p) => (
        <span key={p} className={CHIP_SOFT}>
          <TechIcon option={findLanguageOption(p)} className="h-3.5 w-3.5" />
          {p}
        </span>
      ))}
      <span className={chip}>{picks.length > 3 ? `+${picks.length - 3} more` : `up to ${MAX_PICKS}`}</span>
    </>,
    <>
      {DIFFICULTIES.map((d) => (
        <span key={d} className={cn(chip, d === difficulty && "border-white/30 bg-white/[0.09] text-white")}>
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", DIFF[d].dot)} />
          {DIFF[d].rule}
          {d === difficulty && <span className="sr-only"> (your level)</span>}
        </span>
      ))}
    </>,
    <>
      <span className={CHIP_SOFT}>
        <Dot tone="good" />
        Active
      </span>
      <span className={CHIP_SOFT}>
        <Dot tone="bad" />
        Inactive
      </span>
    </>,
    <>
      <span className={CHIP_SOFT}>
        <UserCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        Claim check
      </span>
      <span className={CHIP_SOFT}>
        <PenLine aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        Proposal
      </span>
      <span className={CHIP_SOFT}>
        <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        Learn guides
      </span>
    </>,
  ]
  return (
    <section aria-labelledby="hunt-how" className="mt-14 min-[512px]:mt-16">
      <SectionTitle as="h3">
        <span id="hunt-how">How a search works</span>
      </SectionTitle>
      <ol className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.06] min-[614px]:grid-cols-2 min-[1024px]:grid-cols-4">
        {HOW_STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3.5 bg-[#0b0b0b] p-4 transition-colors duration-300 hover:bg-[#0e0e0e] min-[512px]:p-5">
            <div className="flex items-center justify-between gap-3">
              <IconTile className="h-9 w-9">
                <s.icon className="h-4 w-4" strokeWidth={2} />
              </IconTile>
              <span aria-hidden="true" className="font-mono text-[11px] font-semibold tracking-[0.14em] text-neutral-400">
                0{i + 1}
              </span>
            </div>
            <div className="min-w-0">
              <h4 className="text-[14.5px] font-medium text-neutral-100">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
              </h4>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-neutral-400">{s.text}</p>
            </div>
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">{tags[i]}</div>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The one control a first-time visitor needs: the stack they are about to search, and the button that searches it. */
function HeroSearch({
  picks,
  difficulty,
  filterCount,
  onOpenPicker,
  onSearch,
}: {
  picks: string[]
  difficulty: Difficulty
  filterCount: number
  onOpenPicker: () => void
  onSearch: () => void
}) {
  return (
    <div className="hunt-rise mt-7" style={cssVars({ "--d": "150ms" })}>
      <div className="flex flex-col gap-2 rounded-xl border border-white/[0.12] bg-[#0d0d0d] p-2 min-[512px]:flex-row min-[512px]:items-center">
        <button
          type="button"
          onClick={onOpenPicker}
          aria-haspopup="dialog"
          className="group flex h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-3 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <span aria-hidden="true" className="flex shrink-0 -space-x-2">
            {picks.length === 0 ? (
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-white/25 text-neutral-400">
                <Plus className="h-4 w-4" strokeWidth={2} />
              </span>
            ) : (
              picks.slice(0, 3).map((p) => (
                <span key={p} className="flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#161616]">
                  <TechIcon option={findLanguageOption(p)} className="h-4 w-4" />
                </span>
              ))
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">Stack</span>
            <span className="block truncate text-[15px] font-medium text-neutral-100">{picks.length > 0 ? picks.join(", ") : "Choose your stack"}</span>
          </span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-400 transition-colors group-hover:text-neutral-200" strokeWidth={2} />
        </button>
        <Button id="hunt-hero-search" type="button" onClick={onSearch} disabled={picks.length === 0} className={cn(SEARCH_BTN, "h-14 px-7 text-[14.5px] disabled:opacity-60")}>
          <Search className="h-4 w-4" strokeWidth={2.25} />
          Search issues
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[12.5px] text-neutral-400">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", DIFF[difficulty].dot)} />
          {DIFF[difficulty].label} difficulty
          <span className="sr-only"> (label: {DIFF[difficulty].rule})</span>
        </span>
        <FiltersButton count={filterCount} className="h-9 px-3 text-[12.5px]" />
        <span className="hidden min-[819px]:inline">Change it, or add paid bounties, in the sidebar.</span>
      </div>
    </div>
  )
}

function Landing({
  picks,
  difficulty,
  filterCount,
  notice,
  onOpenPicker,
  onSearch,
  onRunTemplate,
}: {
  picks: string[]
  difficulty: Difficulty
  filterCount: number
  /** A line that explains why the page looks the way it does (filled in from a link, a search was cancelled). */
  notice: string | null
  onOpenPicker: () => void
  onSearch: () => void
  onRunTemplate: (t: Template) => void
}) {
  return (
    <div className="relative">
      <div aria-hidden="true" className="hunt-dots pointer-events-none absolute inset-x-0 top-0 h-[480px]" />
      <div className="relative mx-auto w-full max-w-[1280px] px-4 pb-16 pt-8 min-[512px]:px-6 min-[512px]:pt-12 min-[819px]:pt-16">
        <section aria-labelledby="hunt-hero" className="grid items-center gap-10 min-[614px]:grid-cols-[minmax(0,1fr)_200px] min-[819px]:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0">
            <h2 id="hunt-hero" className="hunt-blur text-balance text-[30px] font-semibold leading-[1.1] tracking-tight text-white min-[512px]:text-[42px]">
              What do you want to hunt today?
            </h2>
            <p className="hunt-rise mt-3.5 max-w-xl text-[15px] leading-relaxed text-neutral-400 min-[512px]:text-[16px]" style={cssVars({ "--d": "90ms" })}>
              Pick a stack and a difficulty. Hunt finds open GitHub issues that fit, from active repos.
            </p>
            <HeroSearch picks={picks} difficulty={difficulty} filterCount={filterCount} onOpenPicker={onOpenPicker} onSearch={onSearch} />
            {notice && (
              <p role="status" className="hunt-rise mt-3 flex items-start gap-2 px-1 text-[12.5px] leading-relaxed text-neutral-300">
                <InfoIcon aria-hidden="true" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-neutral-400" strokeWidth={2} />
                <span>{notice}</span>
              </p>
            )}
          </div>

          <div aria-hidden="true" className="hunt-fade mx-auto hidden w-full min-[614px]:block">
            <div className="hunt-scope">
              <span className="hunt-blip" style={cssVars({ "--x": "66%", "--y": "30%" })} />
              <span className="hunt-blip" style={cssVars({ "--x": "34%", "--y": "40%" })} />
              <span className="hunt-blip" style={cssVars({ "--x": "58%", "--y": "70%" })} />
              <span className="hunt-blip" style={cssVars({ "--x": "27%", "--y": "66%" })} />
              <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#090909] ring-1 ring-white/10">
                <HuntMark className="h-8 w-8" />
              </span>
            </div>
          </div>
        </section>

        <StartingPoints onRun={onRunTemplate} />

        <HowItWorks picks={picks} difficulty={difficulty} />
      </div>
    </div>
  )
}

function StatePanel({
  icon, tone = "neutral", title, message, role, children,
}: {
  icon: ReactNode
  tone?: "neutral" | "danger"
  title: string
  message: ReactNode
  role?: "alert" | "status"
  children?: ReactNode
}) {
  return (
    <div role={role} className="hunt-rise mx-auto w-full max-w-lg px-4 py-12 min-[512px]:py-20">
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0d0d] px-6 pb-7 pt-9 text-center min-[512px]:px-9">
        <div aria-hidden="true" className="hunt-dots pointer-events-none absolute inset-x-0 top-0 h-40 opacity-70" />
        <span
          className={cn(
            "relative mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border",
            tone === "danger" ? "border-rose-500/25 bg-rose-500/10 text-rose-400" : "border-white/10 bg-[#141414] text-neutral-200"
          )}
        >
          {icon}
        </span>
        <h2 className="relative mb-1.5 text-[18px] font-semibold tracking-tight text-neutral-100">{title}</h2>
        <p className="relative mx-auto mb-6 max-w-sm text-[13.5px] leading-relaxed text-neutral-400">{message}</p>
        {children && <div className="relative flex flex-wrap items-center justify-center gap-2.5">{children}</div>}
      </div>
    </div>
  )
}

// ── Live progress ────────────────────────────────────────────────────────────
// The server streams what it is doing (see /api/issues?stream=1), and this folds those events into the lines below.
// A stack with more repos behind it produces more lines, because every search and every repo check is reported as it
// finishes. Nothing here is a timer pretending to be progress.

interface SearchLine {
  selection: string
  language: string | null
  ok: boolean
  found: number
  ms: number
}
interface RepoLine {
  repo: string
  active: boolean
  last: string | null
}
interface ProgressState {
  selections: string[]
  queries: number
  searches: SearchLine[]
  merge: { found: number; kept: number } | null
  reposTotal: number | null
  repos: RepoLine[]
}

const NO_PROGRESS: ProgressState = { selections: [], queries: 0, searches: [], merge: null, reposTotal: null, repos: [] }

/** Folds one streamed server event into the progress state. Anything malformed or unknown is ignored. */
function applyProgress(prev: ProgressState | null, ev: Record<string, unknown>): ProgressState | null {
  const base = prev ?? NO_PROGRESS
  switch (ev.t) {
    case "start": {
      const selections = asArr(ev.selections).filter((s): s is string => typeof s === "string")
      return { ...NO_PROGRESS, selections, queries: asNum(ev.queries) || selections.length }
    }
    case "search": {
      const selection = asStr(ev.selection)
      if (!selection) return base
      const line: SearchLine = { selection, language: asStr(ev.language), ok: ev.ok === true, found: asNum(ev.found), ms: asNum(ev.ms) }
      return { ...base, searches: [...base.searches, line] }
    }
    case "merge":
      return { ...base, merge: { found: asNum(ev.found), kept: asNum(ev.kept) } }
    case "repos":
      return { ...base, reposTotal: asNum(ev.total) }
    case "health": {
      const repo = asStr(ev.repo)
      if (!repo) return base
      return { ...base, repos: [...base.repos, { repo, active: ev.active !== false, last: asStr(ev.last) }] }
    }
    default:
      return prev
  }
}

type StageState = "done" | "active" | "pending"

function Stage({ state, title, hint, aside, last, children }: { state: StageState; title: string; hint?: string; aside?: ReactNode; last?: boolean; children?: ReactNode }) {
  return (
    <li className={cn("relative flex gap-3", last ? "pb-1" : "pb-4")}>
      {!last && <span className={cn("absolute bottom-[-2px] left-[8.5px] top-[22px] w-px", state === "done" ? "bg-white/25" : "bg-white/[0.08]")} />}
      <span className="relative mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center">
        {state === "done" ? (
          <span className="hunt-pop flex h-[18px] w-[18px] items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
            <Check className="h-3 w-3" strokeWidth={2.5} />
          </span>
        ) : state === "active" ? (
          <span className="h-[14px] w-[14px] animate-spin rounded-full border-2 border-white/15 border-t-white motion-reduce:[animation-duration:3s]" />
        ) : (
          <span className="h-[14px] w-[14px] rounded-full border border-white/25" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className={cn("text-[13.5px] font-medium", state === "pending" ? "text-neutral-400" : "text-neutral-100")}>{title}</p>
          {aside && state !== "pending" && <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-neutral-400">{aside}</span>}
        </div>
        {hint && state === "active" && <p className="hunt-fade mt-0.5 text-[12px] leading-snug text-neutral-400">{hint}</p>}
        {children}
      </div>
    </li>
  )
}

const LOG_LINE = "hunt-rise flex min-w-0 items-center justify-between gap-3 font-mono text-[12px] leading-5"
const HEALTH_LINES = 6

interface SearchProgressModel {
  progress: ProgressState | null
  p: ProgressState
  searchState: StageState
  mergeState: StageState
  healthState: StageState
  finished: boolean
  recent: ProgressState["repos"]
  earlier: number
  summary: string
  step: number
  fraction: number
  waitingOn: string[]
  planned: number
  spoken: string
}

function buildSearchProgressModel(progress: ProgressState | null, picks: string[], target: string, difficulty: Difficulty, bounty: boolean): SearchProgressModel {
  const p = progress ?? NO_PROGRESS
  const searchState: StageState = p.queries > 0 && p.searches.length >= p.queries ? "done" : "active"
  const mergeState: StageState = p.merge ? "done" : searchState === "done" ? "active" : "pending"
  const healthState: StageState = p.reposTotal === null ? "pending" : p.repos.length >= p.reposTotal ? "done" : "active"
  const recent = p.repos.slice(-HEALTH_LINES).reverse()
  const searchShare = p.queries > 0 ? Math.min(1, p.searches.length / p.queries) : 0
  const healthShare = p.reposTotal === null ? 0 : p.reposTotal === 0 ? 1 : Math.min(1, p.repos.length / p.reposTotal)
  const fraction = 0.4 * searchShare + (p.merge ? 0.1 : 0) + 0.5 * healthShare
  const answered = new Set(p.searches.map((s) => s.selection.toLowerCase()))
  const waitingOn = searchState === "active" ? picks.filter((label) => !answered.has(label.toLowerCase())) : []
  const step = p.merge ? 3 : searchState === "done" ? 2 : 1
  const spoken = `Step ${step} of 3. ${healthState === "pending" ? (mergeState === "pending" ? "Searching GitHub" : "Combining results") : `Checking ${p.reposTotal} ${p.reposTotal === 1 ? "repository" : "repositories"}`}`
  return { progress, p, searchState, mergeState, healthState, finished: healthState === "done", recent, earlier: p.repos.length - recent.length, summary: [target, DIFF[difficulty].label, bounty ? "Paid bounties" : null].filter(Boolean).join(" · "), step, fraction, waitingOn, planned: p.queries || picks.length, spoken }
}

function SearchProgressHeader({ summary, step, elapsed, onCancel }: { summary: string; step: number; elapsed: number; onCancel: () => void }) {
  return <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 min-[512px]:px-5"><div aria-hidden="true" className="min-w-0"><p className="text-[14px] font-medium text-neutral-100">Searching GitHub</p><p className="truncate text-[12.5px] text-neutral-400">{summary}</p></div><div className="flex shrink-0 items-center gap-2"><span aria-hidden="true" className="hidden font-mono text-[11.5px] text-neutral-400 min-[512px]:inline">Step {step} of 3</span><span aria-hidden="true" className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[12px] tabular-nums text-neutral-300">{formatElapsed(elapsed)}</span><button type="button" onClick={onCancel} className={cn(ACTION_BTN, "gap-1.5")}><X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />Cancel<span className="sr-only"> search</span></button></div></div>
}

function SearchProgressBar({ progress, fraction }: { progress: ProgressState | null; fraction: number }) {
  return <div aria-hidden="true" className="relative h-[2px] overflow-hidden bg-white/[0.06]">{progress === null ? <span className="hunt-bar absolute inset-y-0 left-0 w-1/3 bg-white/50 motion-reduce:hidden" /> : <span className="absolute inset-0 origin-left bg-white/70 transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${Math.max(0.04, fraction)})` }} />}</div>
}

function SearchQueriesStage({ model }: { model: SearchProgressModel }) {
  const { p, searchState, planned, waitingOn } = model
  return <Stage state={searchState} title={planned > 1 ? `Running ${planned} searches` : "Running the search"} hint="One GitHub search for every stack, all at once." aside={p.queries > 0 ? `${Math.min(p.searches.length, p.queries)}/${p.queries}` : undefined}>
    {(p.searches.length > 0 || waitingOn.length > 0) && <ul className="mt-2 space-y-1">{p.searches.map((s) => <li key={JSON.stringify([s.selection, s.language])} className={LOG_LINE}><span className="flex min-w-0 items-center gap-2 text-neutral-200"><TechIcon option={findLanguageOption(s.selection)} className="h-3 w-3" /><span className="truncate">{findLanguageOption(s.selection)?.label ?? s.selection}<span className="text-neutral-400"> in {s.language ? `${findLanguageOption(s.language)?.label ?? s.language} repos` : "any language"}</span></span></span><span className={cn("shrink-0 tabular-nums", s.ok ? "text-neutral-400" : "text-rose-300")}>{s.ok ? `${s.found} found · ${s.ms} ms` : "failed"}</span></li>)}{waitingOn.map((label) => <li key={`waiting-${label}`} className={LOG_LINE}><span className="flex min-w-0 items-center gap-2 text-neutral-300"><TechIcon option={findLanguageOption(label)} className="h-3 w-3" /><span className="truncate">{label}</span></span><span className="shrink-0 text-neutral-400">searching</span></li>)}</ul>}
  </Stage>
}

function SearchMergeStage({ model }: { model: SearchProgressModel }) {
  const { p, mergeState } = model
  return <Stage state={mergeState} title="Sharing results across your stacks" hint="So a busy stack can't crowd out the others.">{p.merge && <p className={cn(LOG_LINE, "mt-2 justify-start text-neutral-400")}>{p.merge.found} found, {p.merge.kept} kept{p.selections.length > 1 ? `, a fair share for each of ${p.selections.length} stacks` : ""}</p>}</Stage>
}

function SearchHealthStage({ model }: { model: SearchProgressModel }) {
  const { p, healthState, recent, earlier } = model
  return <Stage last state={healthState} title="Checking repo health" hint="Active means a pull request was merged in the last six months." aside={p.reposTotal !== null ? (p.reposTotal === 0 ? "none" : `${Math.min(p.repos.length, p.reposTotal)}/${p.reposTotal} repos`) : undefined}>
    {recent.length > 0 && <ul className="mt-2 space-y-1">{recent.map((r) => <li key={r.repo} className={LOG_LINE}><span className="flex min-w-0 items-center gap-2 text-neutral-200"><Dot tone={r.active ? "good" : "bad"} /><span className="truncate">{r.repo}</span></span><span className={cn("shrink-0", r.active ? "text-neutral-400" : "text-rose-300")}>{r.active ? "Active" : "Inactive"}{r.last ? ` · merged ${timeAgo(r.last)}` : ""}</span></li>)}{earlier > 0 && <li className={cn(LOG_LINE, "justify-start text-neutral-400")}>+{earlier} more checked</li>}</ul>}
  </Stage>
}

function SearchProgress({ progress, picks, target, difficulty, bounty, onCancel }: {
  progress: ProgressState | null; picks: string[]; target: string; difficulty: Difficulty; bounty: boolean; onCancel: () => void
}) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const id = window.setInterval(() => setElapsed(performance.now() - start), 250)
    return () => window.clearInterval(id)
  }, [])
  const model = buildSearchProgressModel(progress, picks, target, difficulty, bounty)
  return <div className="hunt-fade overflow-hidden border-y border-white/[0.07] bg-[#0d0d0d] min-[512px]:rounded-xl min-[512px]:border">
    <span role="status" className="sr-only">{model.spoken}</span>
    <SearchProgressHeader summary={model.summary} step={model.step} elapsed={elapsed} onCancel={onCancel} />
    <SearchProgressBar progress={progress} fraction={model.fraction} />
    <div aria-hidden="true"><ol className="px-4 pb-2 pt-4 min-[512px]:px-5"><SearchQueriesStage model={model} /><SearchMergeStage model={model} /><SearchHealthStage model={model} /></ol>{elapsed > 8000 && !model.finished && <p className="hunt-fade border-t border-white/[0.06] px-4 py-2.5 text-[12.5px] text-neutral-400 min-[512px]:px-5">Still working. GitHub can take a few seconds more for busy stacks.</p>}</div>
  </div>
}

// ────────────────────────────────────────────────────────────────────────────
// Results toolbar (sticky): filters trigger · summary chips · sort
// ────────────────────────────────────────────────────────────────────────────

const CHIP =
  "h-8 shrink-0 gap-1.5 whitespace-nowrap rounded-md border-white/[0.09] bg-white/[0.03] px-2 text-[12px] font-medium text-neutral-300 min-[819px]:h-7"

/** True while an element's content is wider than the element, so it can be given a keyboard stop only when it actually scrolls. */
function useScrollsX() {
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    if (!node) return
    const measure = () => setScrolls(node.scrollWidth > node.clientWidth + 1)
    const resize = new ResizeObserver(measure)
    const mutate = new MutationObserver(measure)
    resize.observe(node)
    mutate.observe(node, { childList: true, subtree: true, characterData: true })
    return () => {
      resize.disconnect()
      mutate.disconnect()
    }
  }, [node])
  return [setNode, scrolls] as const
}

function ResultCount({ n }: { n: number }) {
  const shown = useCountUp(n)
  return (
    <span className="inline-flex shrink-0 items-baseline gap-1.5 font-mono text-[12.5px] text-neutral-300">
      <span aria-hidden="true">
        <span className="font-semibold tabular-nums text-neutral-100">{shown}</span> {n === 1 ? "issue" : "issues"}
      </span>
      <span role="status" className="sr-only">
        {n} {n === 1 ? "issue" : "issues"} found
      </span>
    </span>
  )
}

/** Opens the filters drawer below `lg`. Must sit inside the page-level <Sheet>. Shows how many filters differ from the defaults. */
function FiltersButton({ count, className }: { count: number; className?: string }) {
  return (
    <SheetTrigger asChild>
      <button
        type="button"
        className={cn(
          "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-[13px] font-medium text-neutral-100 outline-none transition-[background-color,border-color,transform] duration-150 hover:border-white/20 hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.97] min-[819px]:hidden",
          className
        )}
      >
        <SlidersHorizontal className="h-4 w-4 text-neutral-300" strokeWidth={2} />
        Filters
        {count > 0 && (
          <>
            <span
              aria-hidden="true"
              className="ml-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-md bg-white/[0.12] px-1 font-mono text-[11px] font-semibold tabular-nums text-white"
            >
              {count}
            </span>
            <span className="sr-only">, {count} active</span>
          </>
        )}
      </button>
    </SheetTrigger>
  )
}

/** The current stack in the toolbar. It is also the way back into the picker, so changing it is one click from the results. */
function StackChip({ picks, onOpen }: { picks: string[]; onOpen: () => void }) {
  const label = picks.length === 0 ? "No stack" : picks.length === 1 ? picks[0] : `${picks[0]} +${picks.length - 1}`
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      title={picks.join(", ")}
      className={cn(
        "group inline-flex shrink-0 cursor-pointer items-center rounded-md border px-2 text-[12px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/50",
        "h-8 gap-1.5 border-white/[0.09] bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:bg-white/[0.07] hover:text-white min-[819px]:h-7"
      )}
    >
      <span aria-hidden="true" className="flex -space-x-1">
        {picks.slice(0, 3).map((p) => (
          <span key={p} className="flex h-4 w-4 items-center justify-center rounded bg-[#161616] ring-1 ring-[#0b0b0b]">
            <TechIcon option={findLanguageOption(p)} className="h-2.5 w-2.5" />
          </span>
        ))}
      </span>
      <span className="sr-only">Stack: {picks.join(", ") || "none"}. </span>
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">Change stack</span>
      <ChevronDown aria-hidden="true" className="h-3 w-3 text-neutral-500 transition-colors group-hover:text-neutral-300" strokeWidth={2} />
    </button>
  )
}

/**
 * Sorting only reorders what is already on the page, so the menu says so. Options are grouped by what they answer
 * (how fresh, how discussed, is it free to claim) and each one explains itself in a line.
 */
function SortMenu({ value, onToggle, onClear, count }: { value: SortBy[]; onToggle: (v: SortBy) => void; onClear: () => void; count: number }) {
  const picked = value.map((v) => SORT_OPTIONS.find((s) => s.value === v)).filter((s): s is SortOption => !!s)
  const selectedSorts = new Set(value)
  const first = picked[0] ?? SORT_OPTIONS[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Sort issues. Current: ${picked.map((p) => p.label).join(", ")}`}
          className="group ml-auto inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] pl-3 pr-2.5 text-[12.5px] outline-none transition-[background-color,border-color] duration-150 hover:border-white/20 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-white/50 data-[state=open]:border-white/25 data-[state=open]:bg-white/[0.07] min-[512px]:ml-0 min-[819px]:h-8"
        >
          <first.icon aria-hidden="true" className="h-3.5 w-3.5 text-neutral-400" strokeWidth={2} />
          <span className="hidden text-neutral-400 min-[400px]:inline">Sort</span>
          <span className="max-w-[8.5rem] truncate font-medium text-neutral-100">{first.short}</span>
          {picked.length > 1 && <span className="font-mono text-[11.5px] text-neutral-400">+{picked.length - 1}</span>}
          <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-neutral-400 transition-transform duration-200 group-data-[state=open]:rotate-180" strokeWidth={2} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="hunt-scroll max-h-[min(calc(80dvh/var(--hz)),44rem)] w-[min(19.5rem,calc(100vw/var(--hz)_-_1.5rem))] overflow-y-auto rounded-xl border-white/10 bg-[#0e0e0e] p-1.5 text-neutral-200 shadow-[0_18px_44px_rgba(0,0,0,0.6)]"
      >
        {SORT_GROUPS.map((g, gi) => (
          <div key={g.label} role="presentation">
            {gi > 0 && <DropdownMenuSeparator className="my-1.5 bg-white/[0.07]" />}
            <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
              {g.label}
            </DropdownMenuLabel>
            {g.options.map((o) => {
              const on = selectedSorts.has(o.value)
              return (
                <DropdownMenuCheckboxItem
                  key={o.value}
                  checked={on}
                  onCheckedChange={() => onToggle(o.value)}
                  // Several sorts can be on at once, so picking one does not close the menu.
                  onSelect={(e) => e.preventDefault()}
                  // The built-in indicator sits on a different side per shadcn version, so it is hidden and drawn once, at the right.
                  className="cursor-pointer rounded-lg py-1.5 pl-2.5 pr-9 focus:bg-white/[0.07] focus:text-white data-[state=checked]:bg-white/[0.06] [&_span[data-state]]:hidden"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <IconTile className={cn(on && "border-white/25 bg-white/[0.09] text-white")}>
                      <o.icon className="h-4 w-4" strokeWidth={2} />
                    </IconTile>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[13px] font-medium text-neutral-100">{o.label}</span>
                      <span className="text-[11.5px] text-neutral-400">{o.hint}</span>
                    </span>
                  </span>
                  {on && <Check aria-hidden="true" className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-100" strokeWidth={2.25} />}
                </DropdownMenuCheckboxItem>
              )
            })}
          </div>
        ))}
        <p className="mt-1.5 border-t border-white/[0.07] px-2.5 pb-1 pt-2 text-[11.5px] leading-snug text-neutral-400">
          Pick several to combine them: each issue is ranked on every pick and the best combined rank comes first. Reorders the {count}{" "}
          {count === 1 ? "issue" : "issues"} already loaded. It doesn&apos;t search again.
        </p>
        {!sameList(value, DEFAULT_SORT) && (
          <DropdownMenuItem
            onSelect={onClear}
            className="mt-1 cursor-pointer rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-neutral-200 focus:bg-white/[0.07] focus:text-white"
          >
            Back to newest first
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ResultsToolbar({
  scrolled,
  busy,
  mode,
  count,
  filterCount,
  difficulty,
  picks,
  bountyOnly,
  activeOnly,
  sortBy,
  onToggleSort,
  onClearSort,
  onOpenPicker,
}: {
  scrolled: boolean
  busy: boolean
  mode: "loading" | "results" | "other"
  count: number
  filterCount: number
  difficulty: Difficulty
  picks: string[]
  bountyOnly: boolean
  activeOnly: boolean
  sortBy: SortBy[]
  onToggleSort: (v: SortBy) => void
  onClearSort: () => void
  onOpenPicker: () => void
}) {
  const showSort = mode === "results" && count > 0
  const [stripRef, stripScrolls] = useScrollsX()

  return (
    <div
      className={cn(
        "sticky top-0 z-20 border-b bg-[#090909]/85 backdrop-blur-xl transition-[border-color,box-shadow] duration-300",
        scrolled ? "border-white/[0.09] shadow-[0_10px_30px_-14px_rgba(0,0,0,0.9)]" : "border-white/[0.05]",
        mode === "other" && "min-[819px]:hidden"
      )}
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 min-[512px]:flex-nowrap min-[512px]:px-6 min-[819px]:py-2">
        <FiltersButton count={filterCount} />

        {/* One scrolling line of chips: never wraps into a tall block, even with every filter on. */}
        <div
          ref={stripRef}
          role="group"
          aria-label="Search summary"
          // Keyboard users can only scroll this line if it can take focus, so it becomes a tab stop only while it overflows.
          tabIndex={stripScrolls ? 0 : undefined}
          className="hunt-hide-scrollbar order-3 flex min-w-0 basis-full items-center gap-2 overflow-x-auto rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50 min-[512px]:order-none min-[512px]:flex-1 min-[512px]:basis-auto"
        >
          {mode === "loading" && (
            <span className="font-mono text-[12.5px] text-neutral-400" aria-hidden="true">
              Searching…
            </span>
          )}

          {mode === "results" && (
            <>
              <ResultCount n={count} />
              <span aria-hidden="true" className="h-4 w-px shrink-0 bg-white/10" />
              <StackChip picks={picks} onOpen={onOpenPicker} />
              <Badge variant="outline" className={CHIP}>
                <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DIFF[difficulty].dot)} />
                {DIFF[difficulty].label}
              </Badge>
              {bountyOnly && (
                <Badge variant="outline" className={CHIP}>
                  <Coins aria-hidden="true" className="h-3 w-3 text-neutral-400" strokeWidth={2} /> Bounties
                </Badge>
              )}
              {activeOnly && (
                <Badge variant="outline" className={CHIP}>
                  <Zap aria-hidden="true" className="h-3 w-3 text-neutral-400" strokeWidth={2} /> Active only
                </Badge>
              )}
            </>
          )}
        </div>

        {showSort && <SortMenu value={sortBy} onToggle={onToggleSort} onClear={onClearSort} count={count} />}
      </div>

      {busy && (
        <div aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[2px] overflow-hidden">
          <div className="hunt-bar h-full w-[28%] rounded-full bg-[#a8ff3e]" />
        </div>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Learn: short plain-English guides for the places in the details panel where a newcomer may not know what
// they are looking at. They are written text, filled in with this issue's own facts, so they cost no AI and
// no API call. A guide opens as one more view of the drawer, so Back and Escape step out of it.
// ────────────────────────────────────────────────────────────────────────────

type LearnId = "issue" | "author" | "assigned" | "labels" | "claim" | "first-pr" | "stats" | "license" | "health" | "community"
type DotTone = "good" | "warn" | "bad" | "muted"

const LEARN_META: Record<LearnId, { title: string; sub: string }> = {
  issue: { title: "Reading an issue", sub: "What to check before you pick one" },
  author: { title: "Who opened it", sub: "What the role beside a name tells you" },
  assigned: { title: "Assigned or open?", sub: "What an assignee means, and how to ask" },
  labels: { title: "What labels mean", sub: "The tags maintainers use to sort issues" },
  claim: { title: "Claiming an issue", sub: "Tell the maintainers you are taking it" },
  "first-pr": { title: "Your first contribution", sub: "From fork to pull request, step by step" },
  stats: { title: "Reading the numbers", sub: "What stars, forks and open issues tell you" },
  license: { title: "The license", sub: "What it allows, and what it means for you" },
  health: { title: "Is this project alive?", sub: "Check before you spend an evening on it" },
  community: { title: "Contributor docs", sub: "The files that tell you how to join in" },
}

/** Official pages the guides point to, as [label, address]. */
const DOCS = {
  issues: ["About issues", "https://docs.github.com/en/issues/tracking-your-work-with-issues/learning-about-issues/about-issues"],
  labels: ["Helpful contributions with labels", "https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/encouraging-helpful-contributions-to-your-project-with-labels"],
  assign: ["Assigning issues and pull requests", "https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/assigning-issues-and-pull-requests-to-other-github-users"],
  contribute: ["How to contribute to open source", "https://opensource.guide/how-to-contribute/"],
  project: ["Contributing to a project", "https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project"],
  linking: ["Linking a pull request to an issue", "https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue"],
  stars: ["Saving repositories with stars", "https://docs.github.com/en/get-started/exploring-projects-on-github/saving-repositories-with-stars"],
  license: ["Licensing a repository", "https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository"],
  legal: ["The legal side of open source", "https://opensource.guide/legal/"],
  profile: ["About community profiles", "https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories"],
  guidelines: ["Setting guidelines for contributors", "https://docs.github.com/articles/setting-guidelines-for-repository-contributors"],
} satisfies Record<string, [string, string]>

interface Lesson {
  lead: string
  /** What is true of this issue or repo right now, so the guide is about this one and not about issues in general. */
  here?: { title: string; lines: { tone: DotTone; text: string }[] }
  /** A short glossary. `mine` tags the entry that applies here. */
  terms?: { term: string; text: string; mine?: string }[]
  steps?: { title: string; text: string; cmd?: [string, string][]; link?: [string, string] }[]
  avoid?: string[]
  docs?: [string, string][]
  next?: LearnId[]
}

interface LearnCtx {
  issue: Issue
  repoFull: string
  repoUrl: string
  name: string
  number: number | null
  repo: Part<RepoInfo>
  community: Part<CommunityInfo>
}

/** [matches the label name, the word shown, what it means, how it reads]. */
const LABEL_GUIDE: [RegExp, string, string, DotTone][] = [
  [/good.?first|beginner|newcomer|first.?timers?|\beasy\b|low.?hanging/i, "good first issue", "The maintainers think a newcomer can do this one.", "good"],
  [/help.?wanted/i, "help wanted", "The maintainers would welcome an outside contributor on this.", "good"],
  [/\bbugs?\b/i, "bug", "Something is broken or behaves wrongly.", "muted"],
  [/enhancement|feature/i, "enhancement", "A new feature, or an improvement to an existing one.", "muted"],
  [/\bdocs?\b|documentation/i, "documentation", "Docs to write or fix. A good first contribution, since you do not need to know the whole codebase.", "muted"],
  [/question|support/i, "question", "Someone is asking for help instead of reporting a problem.", "muted"],
  [/triage/i, "needs triage", "Nobody on the team has looked at it closely yet, so it may still be changed or rejected.", "warn"],
  [/duplicate/i, "duplicate", "The same issue already exists. Follow the original one instead.", "warn"],
  [/won'?t.?fix|invalid/i, "wontfix", "The maintainers decided not to do this. Pick another issue.", "warn"],
]

/** [matches the license id, the name shown, what it means]. */
const LICENSE_GUIDE: [RegExp, string, string][] = [
  [/^(mit|isc)/i, "MIT, ISC", "Very permissive. Anyone may use, change and sell the code if they keep the copyright notice."],
  [/^apache/i, "Apache 2.0", "Permissive, and it grants patent rights. Changed files should say they were changed."],
  [/^bsd/i, "BSD", "Permissive, like MIT. Keep the copyright notice."],
  [/^mpl/i, "MPL 2.0", "Changes to the project's own files must be shared under the same license. Your other code stays yours."],
  [/^gpl/i, "GPL", "Copyleft. If you share software built on this code, you must share it under the same license."],
  [/^lgpl/i, "LGPL", "A lighter copyleft. Changes to the library must be shared, but other software can use it freely."],
  [/^agpl/i, "AGPL", "Copyleft that also covers software offered as an online service."],
  [/unlicense|^cc0/i, "Unlicense, CC0", "Given to the public. Anyone may do anything with it."],
]

function lessonFor(id: LearnId, c: LearnCtx): Lesson {
  const { issue, repoFull, repoUrl, name, number } = c
  const ref = number !== null ? `#${number}` : "this issue"
  const repo = c.repo.status === "ok" ? c.repo.data : null
  const community = c.community.status === "ok" ? c.community.data : null
  const guide = community?.contributingUrl ?? null
  const { assignees } = claimSignals(issue)
  const labelNames = (issue.labels ?? []).map((l) => l.name)
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : (xs[0] ?? ""))

  switch (id) {
    case "issue":
      return {
        lead: "An issue is a written task or problem report. The maintainers decide what happens to it. You decide whether you can help.",
        here: {
          title: "On this issue",
          lines: [
            {
              tone: "muted",
              text: `${issueKind(issue).label}, opened ${timeAgo(issue.created_at)}, with ${plural(issue.comments, "comment", "comments")} and ${plural(issue.reactions?.total_count ?? 0, "reaction", "reactions")}.`,
            },
          ],
        },
        steps: [
          { title: "Is it clear?", text: "A good first issue says what is wrong, what should happen instead, and ideally where in the code to look. If you cannot tell what done looks like, ask before you start." },
          { title: "Can you run the project?", text: "Follow the README to run it on your computer. If you cannot reproduce the problem, say so in a comment. That is useful to the maintainers too." },
          { title: "Is it small enough?", text: "Pick something you can finish in a few hours. A change to a few files gets reviewed faster than a big one." },
          { title: "Is anyone on it?", text: "Check the assignee and the Claim check, so you do not repeat someone else's work." },
        ],
        avoid: [
          "Skipping the comments. A maintainer may already have said the issue is on hold, or pointed to the fix.",
          "Judging difficulty by reactions. A popular issue is not always an easy one.",
        ],
        docs: [DOCS.issues, DOCS.contribute],
        next: ["labels", "claim"],
      }

    case "author": {
      const info = issueInfoOf(issue)
      const role = roleOf(info.association)
      return {
        lead: "GitHub tags the person who opened an issue with how they relate to the project. It helps you judge how far to trust the report.",
        here: info.author
          ? { title: "On this issue", lines: [{ tone: role ? "good" : "muted", text: role ? `${info.author} is tagged ${role}.` : `${info.author} has no tag, so they are a regular community member.` }] }
          : undefined,
        terms: [
          { term: "Maintainer", text: "Owns the repo, belongs to its organization, or was invited to help run it. An issue from a maintainer is usually work the project wants done.", mine: role === "Maintainer" ? "This author" : undefined },
          { term: "Contributor", text: "Has had code merged into this repo before, so they know how the project works.", mine: role === "Contributor" ? "This author" : undefined },
          { term: "First-time contributor", text: "This is their first contribution here. The report may be right, but it can need a closer look.", mine: role === "First-time contributor" ? "This author" : undefined },
          { term: "No tag", text: "An ordinary community member, which is most people who report problems.", mine: info.author && !role ? "This author" : undefined },
        ],
        steps: [
          { title: "From a maintainer", text: "Usually safe to take, because the project wants it. Ask in the thread if anything is unclear." },
          { title: "From anyone else", text: "Try to reproduce the problem first. If you can, say so in a comment. That shows the report is real before you spend time on it." },
        ],
        next: ["claim", "assigned"],
      }
    }

    case "assigned":
      return {
        lead: "An assignee is someone the project has asked, or allowed, to work on the issue. It does not always mean they are still doing it.",
        here: {
          title: "On this issue",
          lines: [
            assignees.length
              ? { tone: "warn", text: `${assignees.length > 3 ? `${assignees.slice(0, 2).join(", ")} and ${assignees.length - 2} more` : list(assignees)} ${assignees.length === 1 ? "is" : "are"} assigned to ${ref}.` }
              : { tone: "good", text: `Nobody is assigned to ${ref}, so you can ask to take it.` },
          ],
        },
        steps: assignees.length
          ? [
              { title: "See what they have done", text: `Select ${assignees[0]} in the Assignee row to see what they have done here, then open the Claim check. A linked pull request means they are on it.` },
              { title: "Ask if it has gone quiet", text: `If there is no sign of work for a few weeks, comment: “Hi @${assignees[0]}, are you still on this? I would like to take it if not.” Give them several days to answer.` },
              { title: "Or pick another issue", text: "There are plenty. Do not wait on one that may never move." },
            ]
          : [
              { title: "Read the thread first", text: "Someone may have asked to take it without being assigned yet. The Claim check flags comments that ask." },
              { title: "Ask to take it", text: "Comment that you would like to work on it, and how you plan to. Draft proposal writes a starting point you can edit." },
              { title: "Wait for a yes", text: "Many projects only let a maintainer assign issues. Some use a bot command such as `/assign`. The contributing guide says which." },
            ],
        avoid: [
          "Starting on an assigned issue without asking. Two people doing the same work wastes both of your time.",
          "Pinging the maintainers again and again. One polite follow-up after a few days is enough.",
        ],
        docs: [DOCS.assign],
        next: ["claim", "community"],
      }

    case "labels": {
      const known = (label: string) => LABEL_GUIDE.find(([re]) => re.test(label))
      return {
        lead: "Labels are short tags that maintainers put on issues to sort them. Each project picks its own, so the same word can mean slightly different things.",
        here: {
          title: "On this issue",
          lines: labelNames.length
            ? labelNames.slice(0, 5).map((label) => {
                const k = known(label)
                return { tone: k ? k[3] : "muted", text: `\`${label}\`: ${k ? k[2].replace(/^./, (ch) => ch.toLowerCase()) : "this project's own label."}` }
              })
            : [{ tone: "muted", text: "This issue has no labels yet. That usually means nobody has sorted it." }],
        },
        terms: LABEL_GUIDE.map(([re, term, text]) => ({ term, text, mine: labelNames.some((l) => re.test(l)) ? "On this issue" : undefined })),
        steps: [{ title: "Not on the list?", text: "Then it is the project's own label. Its labels page lists every label with a short description.", link: [`Labels in ${name}`, `https://github.com/${repoFull}/labels`] }],
        avoid: ["Treating a label as a promise. “Good first issue” is a maintainer's guess. Read the issue to see if it suits you."],
        docs: [DOCS.labels],
        next: ["issue", "claim"],
      }
    }

    case "claim":
      return {
        lead: "Claiming means telling the maintainers you plan to work on an issue, so two people do not do the same job. On most projects it is a comment. Some also need a maintainer to assign it to you.",
        here: {
          title: "On this issue",
          lines: [
            assignees.length
              ? { tone: "warn", text: `${assignees[0]} is already assigned. Ask in the thread before you start.` }
              : { tone: "good", text: `Nobody is assigned. ${issue.comments === 0 ? "There are no comments yet." : `Read the ${plural(issue.comments, "comment", "comments")} first.`}` },
          ],
        },
        steps: [
          { title: "Read the whole thread", text: "Open the Claim check. It lists linked pull requests and flags comments that already ask to take the issue." },
          {
            title: "Read how the project does it",
            text: guide ? "The contributing guide may say how to claim: wait to be assigned, use a bot command, or just start." : "Look for a CONTRIBUTING file in the repo. It may say how to claim an issue.",
            link: guide ? ["Open the contributing guide", guide] : undefined,
          },
          { title: "Write a short comment", text: "Say you would like to take it, what you understand the problem to be, and how you plan to fix it. Two or three sentences is enough. Draft proposal writes a starting point you can edit." },
          { title: "Wait for a reply", text: "Maintainers can take a few days. Do not open a pull request before you hear back, unless the guide says to." },
          { title: "Keep them posted", text: "If you cannot finish, say so in the thread so someone else can take it. That is welcome, not a failure." },
        ],
        avoid: [
          "Posting only “can I work on this?”. It gives the maintainers nothing to decide with.",
          "Overstating your experience. Saying what you have and have not done is fine, and it sets the right expectations.",
          "Claiming several issues at once. Take one, finish it, then take the next.",
        ],
        docs: [DOCS.contribute],
        next: ["assigned", "first-pr"],
      }

    case "first-pr": {
      const slug = slugify(issue.title)
      const branch = `issue-${number ?? "fix"}${slug ? `-${slug}` : ""}`
      const n = number !== null ? `#${number}` : "#ISSUE-NUMBER"
      return {
        lead: "You cannot change someone else's repository directly. You make your own copy (a fork), change that, then ask the project to take your change (a pull request).",
        steps: [
          {
            title: "Fork the repository",
            text: `A fork is your own copy of ${name} under your GitHub account. Using the GitHub CLI? \`gh repo fork ${repoFull} --clone\` does this step and the next at once.`,
            link: ["Open the fork page", `${repoUrl}/fork`],
          },
          {
            title: "Clone your fork",
            text: "Cloning downloads your copy to your computer. Use your own GitHub username in the address. The Clone command in Start contributing points at the original project, which you can read but not push to. The last command links that original as `upstream`, so you can pull in its newer changes later.",
            cmd: [
              ["Clone", `git clone https://github.com/YOUR-USERNAME/${name}.git`],
              ["Folder", `cd ${name}`],
              ["Remote", `git remote add upstream https://github.com/${repoFull}.git`],
            ],
          },
          {
            title: "Find your way around the code",
            text: "Not sure where the problem lives? GitLense explains a repository in plain English, file by file.",
            link: ["Open in GitLense", `/gitlense?url=${encodeURIComponent(issue.html_url)}`],
          },
          { title: "Make a branch", text: "A branch keeps your change apart from the rest of the code. Name it after the issue.", cmd: [["Branch", `git checkout -b ${branch}`]] },
          {
            title: "Make the change and test it",
            text: "Follow the project's guide for how to run the tests and what the code should look like. Keep the change small and only about this issue.",
            link: guide ? ["Open the contributing guide", guide] : undefined,
          },
          {
            title: "Commit and push",
            text: "Replace the message with one line saying what you changed.",
            cmd: [
              ["Stage", "git add -A"],
              ["Commit", `git commit -m "Describe the change (${n})"`],
              ["Push", `git push -u origin ${branch}`],
            ],
          },
          { title: "Open the pull request", text: `After you push, GitHub shows a “Compare & pull request” button on your fork. Say what you changed and why, and write \`Fixes ${n}\` in the description. GitHub then links the issue, and closes it when your pull request is merged.` },
          { title: "Answer the review", text: "Maintainers often ask for changes. Push more commits to the same branch and the pull request updates by itself. A review is part of the process, not a verdict on you." },
        ],
        avoid: [
          "Cloning the original instead of your fork. You will not be able to push, and you will have to set it up again.",
          "Working on your main branch. Always use a branch of your own.",
          "Putting several fixes in one pull request. One issue, one pull request.",
        ],
        docs: [DOCS.project, DOCS.linking],
        next: ["claim", "community"],
      }
    }

    case "stats": {
      const val = (label: string, v?: string | null) => (v == null ? label : `${label} · ${v}`)
      return {
        lead: "These numbers show how popular a project is. They say little about how welcoming it is to newcomers, so treat them as one clue among several.",
        terms: [
          { term: val("Stars", repo && compact(repo.stars)), text: "People who bookmarked the project. A sign of popularity, not of quality." },
          { term: val("Forks", repo && compact(repo.forks)), text: "Copies other people made, mostly to contribute or to build on the code." },
          { term: val("Watching", repo && compact(repo.watchers)), text: "People who get a notification for everything that happens here." },
          { term: val("Open issues", repo && compact(repo.openIssues)), text: "Unfinished work. GitHub counts open pull requests in this number too, so fewer of them are issues you can pick." },
          { term: val("License", repo ? (repo.license ?? "None") : undefined), text: "The rules for using the code. The License guide explains what they mean for you." },
          { term: val("Created", repo?.createdAt ? String(new Date(repo.createdAt).getFullYear()) : undefined), text: "The year the repository was started. It shows how long the project has existed, not how active it is now." },
        ],
        avoid: [
          "Choosing by stars. A famous project is not always the friendliest to a first pull request.",
          "Fearing a big open-issues number. Busy projects always have many. Repository health shows whether anyone is answering them.",
        ],
        docs: [DOCS.stars],
        next: ["health", "license"],
      }
    }

    case "license": {
      const lic = repo?.license ?? null
      const hit = lic ? LICENSE_GUIDE.find(([re]) => re.test(lic)) : undefined
      return {
        lead: "A license says what people may do with the code. When you contribute, your change is normally shared under the same license.",
        here: repo
          ? {
              title: `In ${name}`,
              lines: [
                lic
                  ? hit
                    ? { tone: "good", text: `This repository uses ${lic}.` }
                    : { tone: "warn", text: `This repository uses “${lic}”, which is not one of the common ones. Read its LICENSE file before you contribute.` }
                  : { tone: "warn", text: "No license is listed. Without one the author keeps all rights, so ask the maintainers before you put time in." },
              ],
            }
          : undefined,
        terms: LICENSE_GUIDE.map(([re, term, text]) => ({ term, text, mine: lic && re.test(lic) ? "This repo" : undefined })),
        avoid: [
          "Copying code from another project into your change. Only submit code you wrote, or have the right to share under this license.",
          "Assuming no license means free to use. By default the author keeps all rights.",
        ],
        docs: [DOCS.license, DOCS.legal],
        next: ["stats", "community"],
      }
    }

    case "health": {
      const pushed = repo?.pushedAt ?? null
      const days = daysSince(pushed)
      const lines: { tone: DotTone; text: string }[] = []
      if (issue.isActiveRepo !== undefined) {
        lines.push(
          issue.isActiveRepo
            ? { tone: "good", text: "Maintainers are active: a pull request was merged in the last 6 months." }
            : { tone: "bad", text: issue.repoLastActivityAt ? `No pull request has been merged since ${formatExactDate(issue.repoLastActivityAt)}.` : "No pull request was merged in the last 6 months." }
        )
      }
      if (issue.repoMerge && issue.repoMerge.odds) lines.push({ tone: issue.repoMerge.odds === "high" ? "good" : issue.repoMerge.odds === "medium" ? "warn" : "bad", text: mergeTip(issue.repoMerge) })
      if (pushed) lines.push({ tone: days !== null && days > 180 ? "warn" : "good", text: `Last push ${timeAgo(pushed)}.` })
      return {
        lead: "An issue is only worth your time if someone will review your work. These signals show whether the maintainers are still around.",
        here: lines.length ? { title: `In ${name}`, lines } : undefined,
        terms: [
          { term: "Maintainers", text: "Hunt calls a repository active when it merged a pull request in the last 6 months. That is the best sign your own pull request will get a review." },
          { term: "Merge record", text: "Of the recent pull requests from people outside the team, how many were merged. High is 60% or more, Medium 30–59%, Low under 30%, and with fewer than 6 such pull requests Hunt gives no label. It describes the repository, not your change, so a High repo can still turn yours down." },
          { term: "Last push", text: "When code was last pushed to any branch. Bots and automatic updates count, so it can look busier than it is." },
          { term: "Community profile", text: "How many of the standard contributor files exist. The Contributor docs guide covers them." },
        ],
        steps: [
          { title: "Check how fast reviews happen", text: "Open the closed pull requests and look at how long recent ones waited for a first reply.", link: ["Closed pull requests", `${repoUrl}/pulls?q=is%3Apr+is%3Aclosed`] },
          { title: "Read a few issue threads", text: "Do maintainers answer within days? A project that answers others will answer you." },
        ],
        avoid: ["Treating Inactive as a ban. A small, stable project may merge rarely and still welcome fixes. Ask in the thread if you are unsure."],
        docs: [DOCS.contribute],
        next: ["community", "stats"],
      }
    }

    case "community": {
      const d = community
      const files: [boolean, string][] = d
        ? [[d.contributing, "a contributing guide"], [d.conduct, "a code of conduct"], [d.issueTemplate, "issue templates"], [d.prTemplate, "a PR template"]]
        : []
      const have = files.filter(([ok]) => ok).map(([, label]) => label)
      const miss = files.filter(([ok]) => !ok).map(([, label]) => label)
      return {
        lead: "Projects keep a few standard files that tell newcomers how things work. GitHub scores how many of them a repository has. The more it has, the easier a first contribution usually is.",
        here: d
          ? {
              title: `In ${name}`,
              lines: [
                d.contributing
                  ? { tone: "good", text: "It has a contributing guide. Read it before you write code." }
                  : { tone: "warn", text: "It has no contributing guide. Read the README and a few merged pull requests to learn how things are done." },
                { tone: "muted", text: [d.score !== null && `Community profile ${d.score}%.`, have.length > 0 && `Has ${list(have)}.`, miss.length > 0 && `Missing ${list(miss)}.`].filter(Boolean).join(" ") },
              ],
            }
          : undefined,
        terms: [
          { term: "Contributing guide", text: "How to set up the project, the code style, how to name branches and write commits, and how to claim an issue." },
          { term: "Code of conduct", text: "How people are expected to behave, and what happens when they do not." },
          { term: "Issue templates", text: "Forms that ask reporters for the details a fix needs." },
          { term: "PR template", text: "A checklist that appears when you open a pull request. Answer every item." },
        ],
        steps: [{ title: "No contributing guide?", text: "Read the README, then open two or three recently merged pull requests and copy how they are named and described." }],
        docs: [DOCS.profile, DOCS.guidelines],
        next: ["first-pr", "claim"],
      }
    }
  }
}

/** Renders `like this` inside a sentence as code. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="rounded border border-white/10 bg-white/[0.05] px-1 py-px font-mono text-[12px] text-neutral-100 [box-decoration-break:clone]">
            {part}
          </code>
        ) : (
          part
        )
      )}
    </>
  )
}

const LEARN_PILL =
  "relative -my-1 inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 text-[11.5px] font-medium text-neutral-300 outline-none transition-colors duration-150 after:absolute after:-inset-2 after:content-[''] hover:border-white/25 hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"

/** The "Learn" button at the top of a block. Its name says which guide it opens. */
function LearnButton({ id, onLearn }: { id: LearnId; onLearn: (id: LearnId) => void }) {
  return (
    <button type="button" onClick={() => onLearn(id)} aria-label={`Learn: ${LEARN_META[id].title}`} className={LEARN_PILL}>
      <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
      Learn
    </button>
  )
}

/** One guide, as a view of the drawer. */
function LearnView({ id, issue, repoFull, repoUrl, details, onLearn }: { id: LearnId; issue: Issue; repoFull: string; repoUrl: string; details: RepoDetails; onLearn: (id: LearnId) => void }) {
  const [copied, copy] = useCopied()
  const [, name] = splitRepo(repoFull)
  const L = lessonFor(id, { issue, repoFull, repoUrl, name, number: issueNumber(issue.html_url), repo: details.repo, community: details.community })
  const text = "text-[13px] leading-relaxed"
  return (
    <div className="space-y-6 px-4 py-5 min-[512px]:px-6">
      <p className="text-[14px] leading-relaxed text-neutral-200">
        <Rich text={L.lead} />
      </p>

      {L.here && (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">{L.here.title}</p>
          <ul className="mt-2 space-y-1.5">
            {L.here.lines.map((l, i) => (
              <li key={l.text} className={cn("flex items-start gap-2.5 text-neutral-100", text)}>
                <span className="mt-[7px] flex">
                  <Dot tone={l.tone} />
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <Rich text={l.text} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {L.terms && (
        <section>
          <SectionTitle as="h3">The words</SectionTitle>
          <dl className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">
            {L.terms.map((t) => (
              <div key={t.term} className={cn("px-3.5 py-3", t.mine && "bg-white/[0.04]")}>
                <dt className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12.5px] font-semibold text-neutral-100">
                  {t.term}
                  {t.mine && <span className={cn(CHIP_SOFT, "py-0 text-[11px] font-medium")}>{t.mine}</span>}
                </dt>
                <dd className={cn("mt-1 text-neutral-300", text)}>{t.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {L.steps && (
        <section>
          <SectionTitle as="h3">What to do</SectionTitle>
          <ol className="space-y-4">
            {L.steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span aria-hidden="true" className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] font-mono text-[11.5px] font-semibold text-neutral-200">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-medium leading-snug text-neutral-100">{s.title}</p>
                  <p className={cn("mt-0.5 text-neutral-400", text)}>
                    <Rich text={s.text} />
                  </p>
                  {s.cmd && (
                    <div className="mt-2.5 space-y-1.5">
                      {s.cmd.map(([label, value]) => (
                        <CopyRow key={label} label={label} value={value} copied={copied === `${i}:${label}`} onCopy={() => void copy(`${i}:${label}`, value)} />
                      ))}
                    </div>
                  )}
                  {s.link && (
                    <ExtLink
                      href={s.link[1]}
                      className="mt-1.5 inline-flex min-h-10 items-center gap-1 rounded text-[12.5px] font-medium text-neutral-200 underline underline-offset-4 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
                    >
                      {s.link[0]} <ArrowUpRight aria-hidden="true" className="h-3 w-3" strokeWidth={2.25} />
                    </ExtLink>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {L.avoid && (
        <section>
          <SectionTitle as="h3">Watch out</SectionTitle>
          <ul className="space-y-2.5">
            {L.avoid.map((a) => (
              <li key={a} className={cn("flex gap-2.5 text-neutral-300", text)}>
                <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span className="min-w-0">{a}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(L.next || L.docs) && (
        <section>
          <SectionTitle as="h3">Keep learning</SectionTitle>
          <div className="space-y-2">
            {L.next?.map((n) => (
              <ActionRow key={n} icon={GraduationCap} title={LEARN_META[n].title} detail={LEARN_META[n].sub} onClick={() => onLearn(n)} />
            ))}
            {L.docs?.map(([label, href]) => (
              <ActionRow key={href} icon={BookOpen} title={label} detail={hostOf(href)} href={href} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Issue details drawer, part 1: the blocks. Every block loads and fails on its own (see useRepoDetails),
// so a slow or limited GitHub never blanks the whole panel.
// ────────────────────────────────────────────────────────────────────────────

function DetailBlock({ title, aside, delay = 0, children }: { title: string; aside?: ReactNode; delay?: number; children: ReactNode }) {
  return (
    <section className="hunt-rise px-4 py-5 min-[512px]:px-6" style={cssVars({ "--d": `${delay}ms` })}>
      <SectionTitle as="h3" aside={aside}>
        {title}
      </SectionTitle>
      {children}
    </section>
  )
}

/** One label/value row. Used inside a <dl>. With `learn`, the label is a button that opens the guide for it. */
function KV({ label, learn, children }: { label: string; learn?: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-4 px-3.5 py-2.5 text-[13px]">
      <dt className="shrink-0 text-neutral-400">
        {learn ? (
          <button
            type="button"
            onClick={learn}
            aria-label={`${label}: what this means`}
            className="-mx-1.5 -my-2.5 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-neutral-400 outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
          >
            {label}
            <InfoIcon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        ) : (
          label
        )}
      </dt>
      <dd className="flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 text-right font-medium text-neutral-100">{children}</dd>
    </div>
  )
}

const ROW_BASE =
  "flex w-full items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-left transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.04]"

/** A bordered row that is either a link (`href`) or a button (`onClick`): icon tile, title, one line of detail, trailing arrow. */
function ActionRow({
  icon: Icon, title, detail, href, onClick, trailing,
}: {
  icon: LucideIcon
  title: ReactNode
  detail?: ReactNode
  href?: string | null
  onClick?: () => void
  trailing?: ReactNode
}) {
  const body = (
    <>
      <IconTile className="h-9 w-9">
        <Icon className="h-4 w-4" strokeWidth={2} />
      </IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium text-neutral-100 [overflow-wrap:anywhere]">{title}</span>
        {detail && <span className="block text-[12px] text-neutral-400 [overflow-wrap:anywhere]">{detail}</span>}
      </span>
      {trailing ??
        (onClick ? (
          <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-400" strokeWidth={2} />
        ) : (
          <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-400" strokeWidth={2} />
        ))}
    </>
  )
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(ROW_BASE, "cursor-pointer", LINK_FOCUS)}>
        {body}
      </button>
    )
  }
  return (
    <ExtLink href={href ?? null} className={cn(ROW_BASE, LINK_FOCUS)}>
      {body}
    </ExtLink>
  )
}

/** A person, as a button that opens their profile inside the drawer. */
function PersonButton({ login, onOpen, size = 16 }: { login: string; onOpen: (login: string) => void; size?: number }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(login)}
      title={`View ${login}`}
      aria-label={`View ${login}`}
      className="-mx-1 inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-neutral-100 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
    >
      <Avatar login={login} size={size} />
      <span className="truncate">{login}</span>
    </button>
  )
}

function roleOf(association: string | null | undefined) {
  switch (association) {
    case "OWNER":
    case "MEMBER":
    case "COLLABORATOR":
      return "Maintainer"
    case "CONTRIBUTOR":
      return "Contributor"
    case "FIRST_TIME_CONTRIBUTOR":
    case "FIRST_TIMER":
      return "First-time contributor"
    default:
      return null
  }
}

function Stat({ icon: Icon, label, value, hint, href, onLearn }: { icon: LucideIcon; label: string; value: ReactNode; hint?: string; href?: string | null; onLearn?: () => void }) {
  const inner = (
    <>
      <span className="flex items-center gap-1.5 text-neutral-400">
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        <span className="truncate font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">{label}</span>
        {onLearn && <InfoIcon aria-hidden="true" className="ml-auto h-3.5 w-3.5 shrink-0" strokeWidth={2} />}
      </span>
      <span className="mt-1 block truncate font-mono text-[17px] font-semibold tabular-nums text-neutral-50">{value}</span>
      {onLearn && <span className="sr-only">. Learn what this means.</span>}
    </>
  )
  const box = "block rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5"
  if (onLearn) {
    return (
      <button type="button" onClick={onLearn} className={cn(box, "w-full cursor-pointer text-left transition-colors hover:border-white/20 hover:bg-white/[0.04]", LINK_FOCUS)}>
        {inner}
      </button>
    )
  }
  if (!href) {
    return (
      <div title={hint} className={box}>
        {inner}
      </div>
    )
  }
  return (
    <ExtLink href={href} className={cn(box, "transition-colors hover:border-white/20 hover:bg-white/[0.04]", LINK_FOCUS)}>
      {inner}
    </ExtLink>
  )
}

// ── This issue ───────────────────────────────────────────────────────────────

function IssueHeading({ issue, number }: { issue: Issue; number: number | null }) {
  return <div className="p-4 pb-3.5"><p className="text-[15.5px] font-medium leading-snug text-neutral-100"><ExtLink href={safeUrl(issue.html_url)} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/50">{issue.title}</ExtLink></p><p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-neutral-400">{number !== null && <span>#{number}</span>}<time dateTime={issue.created_at}>opened {timeAgo(issue.created_at)}</time></p></div>
}

function IssueSummary({ summary, kind }: { summary: string | null; kind: IssueKind }) {
  return <div className="border-t border-white/[0.06] px-4 py-3.5"><p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">What it is about</p>{summary ? <p className="text-[13.5px] leading-relaxed text-neutral-200 [overflow-wrap:anywhere]">{summary}</p> : <p className="text-[13px] leading-relaxed text-neutral-400">No description was written. The title is all there is, so ask in the thread before you start.</p>}<p className="mt-3 flex items-center gap-2 text-[12.5px] text-neutral-400"><KindBadge kind={kind} /><span><span className="font-medium text-neutral-100">{kind.label}.</span> {kind.wants}</span></p></div>
}

function IssueBountyRow({ bounty }: { bounty: Bounty | null }) {
  if (!bounty) return null
  return <KV label="Bounty">{bounty.amount ? <span className="font-mono text-[#a8ff3e]">{bounty.amount}</span> : <span>Marked as a bounty</span>}<span className="font-normal text-neutral-400">{bounty.amount ? (bounty.via ? `· via ${bounty.via}` : "· as the issue states it") : "· amount not stated, check the issue"}</span></KV>
}

function IssueAuthorRow({ info, role, onOpenPerson, onLearn }: { info: IssueInfo; role: string | null; onOpenPerson: (login: string) => void; onLearn: (id: LearnId) => void }) {
  if (!info.author) return null
  return <KV label="Opened by" learn={() => onLearn("author")}><PersonButton login={info.author} onOpen={onOpenPerson} />{role && <span className={cn(CHIP_SOFT, "py-0.5 text-[11.5px]")}>{role}</span>}</KV>
}

function IssueAssigneeRow({ assignees, onOpenPerson, onLearn }: { assignees: string[]; onOpenPerson: (login: string) => void; onLearn: (id: LearnId) => void }) {
  return <KV label="Assignee" learn={() => onLearn("assigned")}>{assignees.length === 0 ? <><Dot tone="good" /><span>Unassigned <span className="font-normal text-neutral-400">· open to claim</span></span></> : <><Dot tone="warn" />{assignees.slice(0, 2).map((a) => <PersonButton key={a} login={a} onOpen={onOpenPerson} />)}{assignees.length > 2 && <span className="font-normal text-neutral-400">+{assignees.length - 2}</span>}</>}</KV>
}

function IssueFactsRows({ issue, info, level, role, bounty, reactions, onOpenPerson, onLearn }: { issue: Issue; info: IssueInfo; level: Difficulty | null; role: string | null; bounty: Bounty | null; reactions: number; onOpenPerson: (login: string) => void; onLearn: (id: LearnId) => void }) {
  return <dl className="divide-y divide-white/[0.06] border-t border-white/[0.06]"><IssueBountyRow bounty={bounty} /><IssueAuthorRow info={info} role={role} onOpenPerson={onOpenPerson} onLearn={onLearn} /><IssueAssigneeRow assignees={info.assignees} onOpenPerson={onOpenPerson} onLearn={onLearn} /><KV label="Level">{level ? <LevelBadge level={level} /> : <span className="font-normal text-neutral-400">No level label</span>}</KV><KV label="Comments"><span className="font-mono tabular-nums">{issue.comments}</span></KV><KV label="Reactions"><span className="font-mono tabular-nums">{reactions}</span></KV></dl>
}

function IssueLabelsList({ labels, repoFull, onLearn }: { labels: IssueInfo["labels"]; repoFull: string; onLearn: (id: LearnId) => void }) {
  if (labels.length === 0) return null
  return <div className="space-y-3 border-t border-white/[0.06] p-4"><ul className="flex flex-wrap gap-1.5" aria-label="Labels">{labels.map((l) => <li key={l.name}><ExtLink href={`https://github.com/${repoFull}/labels/${encodeURIComponent(l.name)}`} className={cn(CHIP_SOFT, "transition-colors hover:border-white/25 hover:text-white", LINK_FOCUS)}><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.color }} />{l.name}</ExtLink></li>)}<li><button type="button" onClick={() => onLearn("labels")} className={cn(CHIP_SOFT, "relative cursor-pointer border-dashed outline-none transition-colors after:absolute after:-inset-2 after:content-[''] hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50")}><InfoIcon aria-hidden="true" className="h-3 w-3" strokeWidth={2.25} />What labels mean</button></li></ul></div>
}

function IssueBlock({ issue, repoFull, number, onOpenPerson, onOpenClaims, onLearn }: { issue: Issue; repoFull: string; number: number | null; onOpenPerson: (login: string) => void; onOpenClaims: () => void; onLearn: (id: LearnId) => void }) {
  const info = issueInfoOf(issue)
  const level = levelOfLabels(issue.labels)
  const role = roleOf(info.association)
  const reactions = issue.reactions?.total_count ?? 0
  const kind = issueKind(issue)
  const summary = issueSummary(issue.body)
  const bounty = bountyFor(issue)
  const commentWord = issue.comments === 1 ? "comment" : "comments"
  const claimDetail = issue.comments > 0 ? `Read the ${issue.comments} ${commentWord} and see linked pull requests` : "No comments yet. See if a pull request already covers it"
  return <DetailBlock title="This issue" aside={<LearnButton id="issue" onLearn={onLearn} />}><div className="rounded-xl border border-white/[0.08] bg-white/[0.02]"><IssueHeading issue={issue} number={number} /><IssueSummary summary={summary} kind={kind} /><IssueFactsRows issue={issue} info={info} level={level} role={role} bounty={bounty} reactions={reactions} onOpenPerson={onOpenPerson} onLearn={onLearn} /><IssueLabelsList labels={info.labels} repoFull={repoFull} onLearn={onLearn} /></div><div className="mt-2.5"><ActionRow icon={MessagesSquare} title="Claim check" detail={claimDetail} onClick={onOpenClaims} /></div></DetailBlock>
}

// ── Copy-ready first steps ───────────────────────────────────────────────────

/** A command with a copy button. It is shown in full, so you see exactly what you will paste. */
function CopyRow({ label, value, copied, onCopy }: { label: string; value: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-white/[0.08] bg-black/30 py-1.5 pl-3 pr-1.5">
      <span className="w-12 shrink-0 pt-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-neutral-400">{label}</span>
      <code className="min-w-0 flex-1 py-[11px] font-mono text-[12.5px] leading-snug text-neutral-200 [overflow-wrap:anywhere]">{value}</code>
      <button
        type="button"
        onClick={onCopy}
        aria-label={copied ? `${label} command copied` : `Copy ${label.toLowerCase()} command`}
        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-neutral-300 outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 min-[819px]:h-8 min-[819px]:w-8"
      >
        {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.25} /> : <Copy className="h-3.5 w-3.5" strokeWidth={2} />}
      </button>
    </div>
  )
}

/** Splits a step at its backticks and sets the parts between them as code. */
function withCode(text: string): ReactNode[] {
  return text.split("`").map((part, i) =>
    i % 2 === 1 ? (
      <code key={i} className="rounded border border-white/10 bg-white/[0.05] px-1 py-px font-mono text-[12px] text-neutral-100">
        {part}
      </code>
    ) : (
      part
    )
  )
}

/** For a bounty issue: how to claim it, from the platform's own docs. Nothing shows for an issue without a bounty. */
function ClaimBlock({ issue }: { issue: Issue }) {
  const bounty = bountyFor(issue)
  if (!bounty) return null
  const guide = claimGuide(bounty.via, issueNumber(issue.html_url))
  return (
    <DetailBlock title="How to claim the bounty" delay={30}>
      <ol className="space-y-2.5">
        {guide.steps.map((step, i) => (
          <li key={step} className="flex gap-3 text-[13px] leading-snug text-neutral-300">
            <span aria-hidden="true" className="w-4 shrink-0 pt-px text-right font-mono text-[12px] tabular-nums text-neutral-400">
              {i + 1}
            </span>
            <span className="min-w-0">{withCode(step)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12.5px] leading-snug text-neutral-400">
        <span className="font-medium text-neutral-200">Payout.</span> {guide.payout}
      </p>
      {guide.docs && (
        <a
          href={guide.docs.href}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-neutral-200 underline decoration-white/25 underline-offset-4 outline-none transition-colors hover:text-white hover:decoration-white/60 focus-visible:ring-2 focus-visible:ring-white/50"
        >
          {guide.docs.label}
          <ArrowUpRight aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
        </a>
      )}
      <p className="mt-2 text-[11.5px] leading-snug text-neutral-400">
        OSHunt reads the bounty from the issue text. It cannot see whether the bounty is still open, so check the issue before you start.
      </p>
    </DetailBlock>
  )
}

function StartBlock({ issue, repoFull, repoUrl, community, onLearn }: { issue: Issue; repoFull: string; repoUrl: string; community: Part<CommunityInfo>; onLearn: (id: LearnId) => void }) {
  const [copied, copy] = useCopied()
  const number = issueNumber(issue.html_url)
  const slug = slugify(issue.title)
  const clone = `git clone https://github.com/${repoFull}.git`
  const branch = `git checkout -b issue-${number ?? "fix"}${slug ? `-${slug}` : ""}`
  const guide = community.status === "ok" ? community.data.contributingUrl : null
  return (
    <DetailBlock title="Start contributing" delay={50} aside={<LearnButton id="first-pr" onLearn={onLearn} />}>
      <div className="space-y-2">
        <CopyRow label="Clone" value={clone} copied={copied === "clone"} onCopy={() => void copy("clone", clone)} />
        <CopyRow label="Branch" value={branch} copied={copied === "branch"} onCopy={() => void copy("branch", branch)} />
      </div>
      <p className="mt-2 text-[11.5px] leading-snug text-neutral-400">To push your own changes, fork first and clone your fork instead.</p>
      <div className={cn("mt-2 grid gap-2", guide && "min-[480px]:grid-cols-2")}>
        <ActionRow icon={GitFork} title="Fork the repo" detail="Opens GitHub's fork page" href={`${repoUrl}/fork`} />
        {guide && <ActionRow icon={BookOpen} title="Contributing guide" detail="Read it before you open a pull request" href={guide} />}
      </div>
    </DetailBlock>
  )
}

// ── Repository: stats, topics, website ───────────────────────────────────────

function OverviewBlock({ repo, languages, repoUrl, onLearn }: { repo: Part<RepoInfo>; languages: Part<LangShare[]>; repoUrl: string; onLearn: (id: LearnId) => void }) {
  if (repo.status === "loading") {
    return (
      <DetailBlock title="Repository" delay={90}>
        <div className="grid grid-cols-2 gap-2 min-[512px]:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[62px] rounded-lg" />
          ))}
        </div>
      </DetailBlock>
    )
  }
  if (repo.status !== "ok") return null
  const r = repo.data
  const showSite = !!r.homepage && !/^https?:\/\/(www\.)?github\.com\//i.test(r.homepage)
  return (
    <DetailBlock title="Repository" delay={90} aside={<LearnButton id="stats" onLearn={onLearn} />}>
      <div className="grid grid-cols-2 gap-2 min-[512px]:grid-cols-3">
        <Stat icon={Star} label="Stars" value={compact(r.stars)} href={`${repoUrl}/stargazers`} />
        <Stat icon={GitFork} label="Forks" value={compact(r.forks)} href={`${repoUrl}/forks`} />
        <Stat icon={Eye} label="Watching" value={compact(r.watchers)} href={`${repoUrl}/watchers`} />
        <Stat icon={CircleDot} label="Open issues" value={compact(r.openIssues)} href={`${repoUrl}/issues`} />
        <Stat icon={Scale} label="License" value={r.license ?? "None"} onLearn={() => onLearn("license")} />
        <Stat icon={Clock} label="Created" value={r.createdAt ? new Date(r.createdAt).getFullYear() : "n/a"} />
      </div>
      <p className="mt-2 text-[11.5px] text-neutral-400">GitHub counts open pull requests in the open issues number.</p>

      {languages.status === "ok" && languages.data.some((l) => l.name !== "Other") && (
        <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Languages">
          {languages.data
            .filter((l) => l.name !== "Other")
            .slice(0, 4)
            .map((l) => (
              <li key={l.name} className={CHIP_SOFT}>
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: langColor(l.name) }} />
                {l.name}
                <span className="font-mono text-[11.5px] tabular-nums text-neutral-400">{l.pct < 1 ? "<1" : Math.round(l.pct)}%</span>
              </li>
            ))}
        </ul>
      )}

      {r.topics.length > 0 && (
        <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Topics">
          {r.topics.slice(0, 8).map((t) => (
            <li key={t}>
              <ExtLink
                href={`https://github.com/topics/${encodeURIComponent(t)}`}
                className={cn(CHIP_SOFT, "transition-colors hover:border-white/25 hover:text-white", LINK_FOCUS)}
              >
                {t}
              </ExtLink>
            </li>
          ))}
          {r.topics.length > 8 && <li className={cn(CHIP_SOFT, "text-neutral-400")}>+{r.topics.length - 8}</li>}
        </ul>
      )}

      {showSite && r.homepage && (
        <div className="mt-3.5">
          <ActionRow icon={Globe} title="Has its own site" detail={hostOf(r.homepage)} href={safeUrl(r.homepage)} />
        </div>
      )}
    </DetailBlock>
  )
}

// ── Repository health ────────────────────────────────────────────────────────

function CheckItem({ ok, label, href }: { ok: boolean; label: string; href?: string | null }) {
  return (
    <li className="flex items-center gap-2 text-[12.5px]">
      <span
        aria-hidden="true"
        className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full", ok ? "bg-emerald-400/15 text-emerald-300" : "bg-white/[0.06] text-neutral-400")}
      >
        {ok ? <Check className="h-3 w-3" strokeWidth={2.5} /> : <Minus className="h-3 w-3" strokeWidth={2.5} />}
      </span>
      {ok && href ? (
        <ExtLink href={href} className="rounded-sm text-neutral-200 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/50">
          {label}
        </ExtLink>
      ) : (
        <span className={ok ? "text-neutral-200" : "text-neutral-400"}>{label}</span>
      )}
      <span className="sr-only">{ok ? ": yes" : ": no"}</span>
    </li>
  )
}

function MaintainerHealthRow({ issue }: { issue: Issue }) {
  if (issue.isActiveRepo === undefined) return null
  const inactive = issue.isActiveRepo === false
  const since = issue.repoLastActivityAt
  return <KV label="Maintainers"><Dot tone={inactive ? "bad" : "good"} />{inactive ? <span>{since ? `Inactive since ${formatExactDate(since)}` : "No merged PRs in 6+ months"}</span> : <span>Active <span className="font-normal text-neutral-400">· merging PRs</span></span>}</KV>
}

function MergeHealthRows({ record, onLearn }: { record: MergeRecord | null | undefined; onLearn: (id: LearnId) => void }) {
  return <>{record !== undefined && <KV label="Merge record" learn={() => onLearn("health")}><MergeRecordValue record={record} /></KV>}{record && record.odds !== null && record.medianHours !== null && <KV label="Time to merge"><span>{describeWait(record.medianHours)}</span><span className="font-normal text-neutral-400">· median</span></KV>}</>
}

function LastPushHealthRow({ repo }: { repo: Part<RepoInfo> }) {
  if (repo.status === "loading") return <KV label="Last push"><Skeleton className="h-4 w-20" /></KV>
  const pushedAt = repo.status === "ok" ? repo.data.pushedAt : null
  if (!pushedAt) return null
  return <KV label="Last push"><Dot tone={(daysSince(pushedAt) ?? 0) > 180 ? "warn" : "good"} /><span>{timeAgo(pushedAt)}</span></KV>
}

function CommunityScoreRow({ community, onLearn }: { community: Part<CommunityInfo>; onLearn: (id: LearnId) => void }) {
  if (community.status === "loading") return <KV label="Community profile"><Skeleton className="h-4 w-24" /></KV>
  if (community.status !== "ok" || community.data.score === null) return null
  return <KV label="Community profile" learn={() => onLearn("community")}><span role="img" aria-label={`${community.data.score} percent`} className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.08]"><span className="block h-full rounded-full bg-neutral-200" style={{ width: `${Math.max(0, Math.min(100, community.data.score))}%` }} /></span><span className="font-mono tabular-nums">{community.data.score}%</span></KV>
}

function MergeSampleNote({ record }: { record: MergeRecord | null | undefined }) {
  if (!record || record.sample <= 0) return null
  return <p className="mt-3 text-[12px] leading-relaxed text-neutral-400">Counted from the repository&apos;s 40 most recent closed pull requests. Maintainers and bots are left out, which leaves {record.sample}. {record.odds === null ? "That is too few to judge." : "High means 60% or more were merged, Medium 30–59%, Low under 30%. It is this repo’s track record, not a promise about your pull request."}</p>
}

function ContributorDocs({ community }: { community: Part<CommunityInfo> }) {
  if (community.status !== "ok") return null
  return <ul className="mt-3.5 grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2" aria-label="Contributor docs"><CheckItem ok={community.data.contributing} label="Contributing guide" href={community.data.contributingUrl} /><CheckItem ok={community.data.conduct} label="Code of conduct" /><CheckItem ok={community.data.issueTemplate} label="Issue templates" /><CheckItem ok={community.data.prTemplate} label="PR template" /></ul>
}

function HealthBlock({ issue, repo, community, onLearn }: { issue: Issue; repo: Part<RepoInfo>; community: Part<CommunityInfo>; onLearn: (id: LearnId) => void }) {
  return <DetailBlock title="Repository health" delay={130} aside={<LearnButton id="health" onLearn={onLearn} />}><dl className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]"><MaintainerHealthRow issue={issue} /><MergeHealthRows record={issue.repoMerge} onLearn={onLearn} /><LastPushHealthRow repo={repo} /><CommunityScoreRow community={community} onLearn={onLearn} /></dl><MergeSampleNote record={issue.repoMerge} /><ContributorDocs community={community} /></DetailBlock>
}

// ── Notices ──────────────────────────────────────────────────────────────────

function DetailsNotice({
  rateResetAt, rateHit, repoMissing, networkFailed, onRetry,
}: {
  rateResetAt?: number
  rateHit: boolean
  repoMissing: boolean
  networkFailed: boolean
  onRetry: () => void
}) {
  if (!rateHit && !repoMissing && !networkFailed) return null
  const title = repoMissing ? "Repository not found" : rateHit ? "GitHub's API limit was reached" : "Couldn't reach GitHub"
  const body = repoMissing
    ? "It may have been renamed, made private or deleted. The issue link still works."
    : rateHit
      ? `Anonymous requests are capped at 60 an hour. The rest of the repo details will load again ${rateResetAt ? `after ${clockTime(rateResetAt)}` : "in a little while"}.`
      : "Some details didn't load. Check your connection and try again."
  return (
    <div role="status" className="flex items-start gap-3 bg-white/[0.025] px-4 py-3.5 min-[512px]:px-6">
      <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-neutral-100">{title}</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-neutral-400">{body}</p>
      </div>
      {!repoMissing && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[12px] font-medium text-neutral-200 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 min-[819px]:h-8"
        >
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
          Retry
        </button>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Issue details drawer, part 2: the drill-down views and the drawer itself.
// The drawer is a small stack of views (the issue, a person, the claim check, a learn guide), so the X always closes
// everything and the back arrow only steps out of the view you opened.
// ────────────────────────────────────────────────────────────────────────────

type DrawerView = { kind: "root" } | { kind: "person"; login: string } | { kind: "claims" } | { kind: "learn"; id: LearnId }
const ROOT_STACK: DrawerView[] = [{ kind: "root" }]

/** How a view is written in the address bar: "claims", "person:octocat", "learn:claim". The issue itself writes nothing. */
function viewParam(v: DrawerView): string | null {
  return v.kind === "claims" ? "claims" : v.kind === "person" ? `person:${v.login}` : v.kind === "learn" ? `learn:${v.id}` : null
}

/** The other way round. Anything that is not a view this panel knows is dropped. */
function parseView(param: string | null): DrawerView | null {
  if (!param) return null
  if (param === "claims") return { kind: "claims" }
  const at = param.indexOf(":")
  const kind = at < 0 ? param : param.slice(0, at)
  const rest = at < 0 ? "" : param.slice(at + 1)
  if (kind === "person" && /^[\w-]{1,39}$/.test(rest)) return { kind: "person", login: rest }
  if (kind === "learn" && Object.prototype.hasOwnProperty.call(LEARN_META, rest)) return { kind: "learn", id: rest as LearnId }
  return null
}

function PartError({ part, what, onRetry }: { part: Extract<Part<unknown>, { status: "error" }>; what: string; onRetry: () => void }) {
  const text =
    part.reason === "rate"
      ? `GitHub's API limit was reached, so ${what} can't load right now.${part.resetAt ? ` Try again after ${clockTime(part.resetAt)}.` : ""}`
      : part.reason === "missing"
        ? `Couldn't find ${what} on GitHub.`
        : `Couldn't reach GitHub to load ${what}.`
  return (
    <div role="status" className="flex items-start gap-3 rounded-lg border border-white/[0.08] bg-white/[0.025] px-3.5 py-3">
      <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
      <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-neutral-300">{text}</p>
      {part.reason !== "missing" && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[12px] font-medium text-neutral-200 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 min-[819px]:h-8"
        >
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
          Retry
        </button>
      )}
    </div>
  )
}

// ── A person ─────────────────────────────────────────────────────────────────

function personRoles(issue: Issue, login: string): string[] {
  const roles: string[] = []
  if (issue.user?.login === login) {
    roles.push("Opened this issue")
    const role = roleOf(issue.author_association)
    if (role) roles.push(role)
  }
  if (claimSignals(issue).assignees.includes(login)) roles.push("Assigned to it")
  return roles
}

function PersonIdentity({ login, part, user }: { login: string; part: Part<UserInfo>; user: UserInfo | null }) {
  return <div className="flex items-start gap-4"><Avatar login={login} size={64} className="rounded-xl" /><div className="min-w-0 flex-1"><h3 className="truncate text-[18px] font-semibold tracking-tight text-white">{user?.name ?? login}</h3><p className="mt-0.5 truncate font-mono text-[12.5px] text-neutral-400">@{login}{user?.isOrg && " · Organization"}</p>{part.status === "loading" ? <span className="mt-2.5 block space-y-1.5"><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-2/3" /></span> : user?.bio && <p className="mt-2.5 text-[13px] leading-relaxed text-neutral-300">{user.bio}</p>}</div></div>
}

function PersonRoleTags({ login, roles }: { login: string; roles: string[] }) {
  if (roles.length === 0) return null
  return <ul aria-label={`${login} on this issue`} className="flex flex-wrap gap-1.5">{roles.map((role) => <li key={role} className={CHIP_SOFT}>{role}</li>)}</ul>
}

function PersonProfileDetails({ user, profile }: { user: UserInfo | null; profile: string }) {
  if (!user) return null
  return <><div className="grid grid-cols-3 gap-2"><Stat icon={Users} label="Followers" value={compact(user.followers)} href={`${profile}?tab=followers`} /><Stat icon={FolderGit2} label="Repos" value={compact(user.repos)} href={`${profile}?tab=repositories`} /><Stat icon={Clock} label="Joined" value={user.since ? new Date(user.since).getFullYear() : "n/a"} /></div><PersonCompanyLocation user={user} /></>
}

function PersonCompanyLocation({ user }: { user: UserInfo }) {
  if (!user.company && !user.location) return null
  return <dl className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">{user.company && <KV label="Company"><span className="truncate">{user.company}</span></KV>}{user.location && <KV label="Location"><MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-400" strokeWidth={2} /><span className="truncate">{user.location}</span></KV>}</dl>
}

function PersonRepositoryLinks({ login, profile, repoUrl }: { login: string; profile: string; repoUrl: string }) {
  const search = (kind: "issues" | "pulls", filter: string) => `${repoUrl}/${kind}?q=${encodeURIComponent(`${filter} author:${login}`)}`
  return <div className="space-y-2"><SectionTitle>In this repository</SectionTitle><ActionRow icon={CircleDot} title="Issues they opened" detail="How their reports tend to go" href={search("issues", "is:issue")} /><ActionRow icon={GitPullRequest} title="Pull requests they opened" detail="What they have shipped here" href={search("pulls", "is:pr")} /><ActionRow icon={UserRound} title="Open the GitHub profile" detail={`github.com/${login}`} href={profile} /></div>
}

function PersonView({ login, issue, repoUrl }: { login: string; issue: Issue; repoUrl: string }) {
  const safe = /^[\w-]{1,39}$/.test(login) ? login : null
  const { part, reload } = useGhPart(safe ? `/users/${safe}` : null, parseUser)
  const user = part.status === "ok" ? part.data : null
  const profile = `https://github.com/${encodeURIComponent(login)}`
  const roles = personRoles(issue, login)
  return <div className="space-y-5 px-4 py-5 min-[512px]:px-6"><PersonIdentity login={login} part={part} user={user} /><PersonRoleTags login={login} roles={roles} />{part.status === "error" && <PartError part={part} what="this profile" onRetry={reload} />}<PersonProfileDetails user={user} profile={profile} /><PersonRepositoryLinks login={login} profile={profile} repoUrl={repoUrl} /></div>
}

// ── Claim check ──────────────────────────────────────────────────────────────

interface Verdict {
  tone: "good" | "warn"
  title: string
  text: string
}

/** A hint built from three things GitHub tells us (assignees, linked pull requests, comments that ask to take it). Never a guarantee. */
function claimVerdict(assignees: string[], asks: CommentInfo[], prs: LinkedPr[], known: boolean): Verdict | null {
  if (assignees.length > 0) {
    const more = assignees.length > 1 ? ` and ${assignees.length - 1} more` : ""
    return { tone: "warn", title: `Assigned to ${assignees[0]}${more}`, text: "Ask in the thread before you start, or pick another issue." }
  }
  const merged = prs.find((p) => p.state === "merged")
  if (merged) return { tone: "warn", title: "A merged pull request mentions this issue", text: `It may already be fixed. Look at #${merged.number} first.` }
  const open = prs.filter((p) => p.state === "open")
  if (open.length > 0) {
    return { tone: "warn", title: `${open.length} open pull ${open.length === 1 ? "request mentions" : "requests mention"} this issue`, text: "Someone may already be working on it." }
  }
  if (asks.length > 0) {
    return { tone: "warn", title: `${asks.length} ${asks.length === 1 ? "comment asks" : "comments ask"} to take it`, text: "Read them below before you claim it." }
  }
  if (!known) return null
  return { tone: "good", title: "No claim found", text: "Nobody is assigned and no comment or pull request asks for it. This is a quick check, not a guarantee, so read the thread before you start." }
}

function ClaimVerdictPanel({ loading, verdict }: { loading: boolean; verdict: Verdict | null }) {
  if (loading && !verdict) return <Skeleton className="h-[74px] rounded-xl" />
  if (!verdict) return null
  const good = verdict.tone === "good"
  return <div role="status" className={cn("flex items-start gap-3 rounded-xl border px-4 py-3.5", good ? "border-emerald-400/20 bg-emerald-400/[0.05]" : "border-amber-400/25 bg-amber-400/[0.06]")}><span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full", good ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300")}>{good ? <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} /> : <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />}</span><div className="min-w-0"><p className="text-[13.5px] font-medium text-neutral-100">{verdict.title}</p><p className="mt-0.5 text-[12.5px] leading-relaxed text-neutral-400">{verdict.text}</p></div></div>
}

function ClaimNumberNotice({ number }: { number: number | null }) {
  if (number !== null) return null
  return <p className="text-[13px] text-neutral-400">This link has no issue number, so its thread can&apos;t be read here.</p>
}

function LinkedPullRequests({ part, prs, onRetry }: { part: Part<LinkedPr[]>; prs: LinkedPr[]; onRetry: () => void }) {
  let body: ReactNode
  if (part.status === "loading") body = <Skeleton className="h-[58px] rounded-lg" />
  else if (part.status === "error") body = <PartError part={part} what="linked pull requests" onRetry={onRetry} />
  else if (prs.length === 0) body = <p className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-[13px] text-neutral-400">None yet.</p>
  else body = <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">{prs.map((p) => <li key={p.number}><ExtLink href={p.url} className={cn("flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.03]", LINK_FOCUS)}><GitPullRequest aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-400" strokeWidth={2} /><span className="min-w-0 flex-1"><span className="block truncate text-[13px] text-neutral-100">{p.title}</span><span className="block truncate font-mono text-[11.5px] text-neutral-400">#{p.number}{p.author && ` by ${p.author}`}</span></span><span className={cn(CHIP_SOFT, "shrink-0")}><Dot tone={p.state === "open" ? "good" : p.state === "merged" ? "muted" : "bad"} />{p.state === "open" ? "Open" : p.state === "merged" ? "Merged" : "Closed"}</span></ExtLink></li>)}</ul>
  return <section><SectionTitle as="h3">Pull requests that mention it</SectionTitle>{body}</section>
}

function ClaimCommentRow({ comment, onOpenPerson }: { comment: CommentInfo; onOpenPerson: (login: string) => void }) {
  const ask = CLAIM_PHRASE.test(comment.text)
  return <li className={cn("px-3.5 py-3", ask && "bg-amber-400/[0.05]")}><div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-neutral-400">{comment.login ? <PersonButton login={comment.login} onOpen={onOpenPerson} size={20} /> : <span>Unknown user</span>}{comment.date && <time dateTime={comment.date}>{timeAgo(comment.date)}</time>}{ask && <span className={cn(CHIP_SOFT, "py-0.5 text-[11.5px] text-amber-200")}>Asks to take it</span>}<ExtLink href={comment.url} className="ml-auto inline-flex items-center gap-1 rounded text-[12px] font-medium text-neutral-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/50">Open <ArrowUpRight aria-hidden="true" className="h-3 w-3" strokeWidth={2} /></ExtLink></div>{comment.text && <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-[13px] leading-relaxed text-neutral-300">{comment.text}</p>}</li>
}

function ClaimComments({ part, comments, issue, onOpenPerson, onRetry }: { part: Part<CommentInfo[]>; comments: CommentInfo[]; issue: Issue; onOpenPerson: (login: string) => void; onRetry: () => void }) {
  let body: ReactNode
  if (part.status === "loading") body = <div className="space-y-2"><Skeleton className="h-[78px] rounded-lg" /><Skeleton className="h-[78px] rounded-lg" /></div>
  else if (part.status === "error") body = <PartError part={part} what="the comments" onRetry={onRetry} />
  else if (comments.length === 0) body = <p className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-[13px] text-neutral-400">No comments yet.</p>
  else body = <><ul className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">{comments.map((comment) => <ClaimCommentRow key={comment.id} comment={comment} onOpenPerson={onOpenPerson} />)}</ul>{issue.comments > comments.length && <p className="mt-2.5 text-[12px] text-neutral-400">Showing the first {comments.length} of {issue.comments}. <ExtLink href={safeUrl(issue.html_url)} className="rounded font-medium text-neutral-200 underline underline-offset-4 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/50">Read the rest on GitHub</ExtLink></p>}</>
  return <section><SectionTitle as="h3" aside={comments.length > 0 ? <span className="font-mono text-[11px] tabular-nums text-neutral-400">{comments.length} shown</span> : undefined}>Comments</SectionTitle>{body}</section>
}

function ClaimsView({ issue, repoFull, number, onOpenPerson, onLearn }: { issue: Issue; repoFull: string; number: number | null; onOpenPerson: (login: string) => void; onLearn: (id: LearnId) => void }) {
  const base = number !== null ? `/repos/${repoFull}/issues/${number}` : null
  const comments = useGhPart(base ? `${base}/comments?per_page=30` : null, parseComments)
  const timeline = useGhPart(base ? `${base}/timeline?per_page=100` : null, parseTimeline, true)
  const list = comments.part.status === "ok" ? comments.part.data : []
  const prs = timeline.part.status === "ok" ? timeline.part.data : []
  const asks = list.filter((comment) => CLAIM_PHRASE.test(comment.text))
  const loading = comments.part.status === "loading" || timeline.part.status === "loading"
  const failed = comments.part.status === "error" || timeline.part.status === "error"
  const verdict = claimVerdict(claimSignals(issue).assignees, asks, prs, !loading && !failed)
  return <div className="space-y-6 px-4 py-5 min-[512px]:px-6"><ClaimVerdictPanel loading={loading} verdict={verdict} /><ClaimNumberNotice number={number} /><ActionRow icon={GraduationCap} title="How to claim an issue" detail="What to check, and what to say" onClick={() => onLearn("claim")} /><LinkedPullRequests part={timeline.part} prs={prs} onRetry={timeline.reload} /><ClaimComments part={comments.part} comments={list} issue={issue} onOpenPerson={onOpenPerson} onRetry={comments.reload} /></div>
}

// ── The drawer ───────────────────────────────────────────────────────────────

function DrawerHeaderTitle({ view, repoUrl, owner, name, verified }: { view: DrawerView; repoUrl: string; owner: string; name: string; verified: boolean }) {
  if (view.kind === "person") return <span className="truncate">@{view.login}</span>
  if (view.kind === "claims") return <>Claim check</>
  if (view.kind === "learn") return <span className="min-w-0 [overflow-wrap:anywhere]">{LEARN_META[view.id].title}</span>
  return <><ExtLink href={repoUrl} className="inline-flex min-w-0 items-center gap-1.5 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/50"><span className="truncate"><span className="text-neutral-400">{owner}</span>{name}</span><ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-400" strokeWidth={2} /></ExtLink>{verified && <span title="Official repository" className="inline-flex shrink-0"><BadgeCheck aria-hidden="true" className="h-4 w-4 text-[#a8ff3e]" strokeWidth={2} /><span className="sr-only">Official repository</span></span>}</>
}

function DrawerHeaderDescription({ view, repo, name, number }: { view: DrawerView; repo: Part<RepoInfo>; name: string; number: number | null }) {
  if (view.kind === "person") return <>Profile and history in {name}</>
  if (view.kind === "claims") return <>Comments and linked pull requests{number !== null ? ` for #${number}` : ""}</>
  if (view.kind === "learn") return <>{LEARN_META[view.id].sub}</>
  if (repo.status === "loading") return <><Skeleton className="h-3.5 w-11/12" /><Skeleton className="mt-1.5 h-3.5 w-2/3" /></>
  if (repo.status === "ok") return <>{repo.data.description ?? "No description provided."}</>
  return <>Repository details are unavailable right now.</>
}

function ArchivedRepoNotice({ archived }: { archived: boolean }) {
  if (!archived) return null
  return <div className="flex items-start gap-3 px-4 py-3.5 min-[512px]:px-6"><Archive aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" strokeWidth={2} /><div><p className="text-[13px] font-medium text-neutral-100">This repository is archived</p><p className="mt-0.5 text-[12.5px] leading-relaxed text-neutral-400">It is read-only, so new comments and pull requests can&apos;t be added.</p></div></div>
}

function IssueDrawerRootContent({ issue, repoFull, number, repoUrl, repo, languages, community, issues, tab, rate, repoMissing, networkFailed, onRetry, onOpenPerson, onOpenClaims, onLearn, onTab, onPickSibling }: {
  issue: Issue; repoFull: string; number: number | null; repoUrl: string; repo: Part<RepoInfo>; languages: Part<LangShare[]>; community: Part<CommunityInfo>; issues: Part<Issue[]>; tab: RepoTab | null; rate: Extract<Part<unknown>, { status: "error" }> | undefined; repoMissing: boolean; networkFailed: boolean; onRetry: () => void; onOpenPerson: (login: string) => void; onOpenClaims: () => void; onLearn: (id: LearnId) => void; onTab: (tab: RepoTab) => void; onPickSibling: (issue: Issue) => void
}) {
  return <div className="divide-y divide-white/[0.06]"><DetailsNotice rateHit={!!rate} rateResetAt={rate?.resetAt} repoMissing={repoMissing} networkFailed={networkFailed} onRetry={onRetry} /><ArchivedRepoNotice archived={repo.status === "ok" && repo.data.archived} /><IssueBlock issue={issue} repoFull={repoFull} number={number} onOpenPerson={onOpenPerson} onOpenClaims={onOpenClaims} onLearn={onLearn} /><ClaimBlock issue={issue} /><StartBlock issue={issue} repoFull={repoFull} repoUrl={repoUrl} community={community} onLearn={onLearn} /><OverviewBlock repo={repo} languages={languages} repoUrl={repoUrl} onLearn={onLearn} /><HealthBlock issue={issue} repo={repo} community={community} onLearn={onLearn} /></div>
}

function DrawerViewContent({ view, issue, repoFull, number, repoUrl, details, tab, rate, repoMissing, networkFailed, onRetry, onOpenPerson, onOpenClaims, onLearn, onTab, onPickSibling }: {
  view: DrawerView; issue: Issue; repoFull: string; number: number | null; repoUrl: string; details: RepoDetails; tab: RepoTab | null; rate: Extract<Part<unknown>, { status: "error" }> | undefined; repoMissing: boolean; networkFailed: boolean; onRetry: () => void; onOpenPerson: (login: string) => void; onOpenClaims: () => void; onLearn: (id: LearnId) => void; onTab: (tab: RepoTab) => void; onPickSibling: (issue: Issue) => void
}) {
  if (view.kind === "person") return <PersonView login={view.login} issue={issue} repoUrl={repoUrl} />
  if (view.kind === "claims") return <ClaimsView issue={issue} repoFull={repoFull} number={number} onOpenPerson={onOpenPerson} onLearn={onLearn} />
  if (view.kind === "learn") return <LearnView id={view.id} issue={issue} repoFull={repoFull} repoUrl={repoUrl} details={details} onLearn={onLearn} />
  return <IssueDrawerRootContent issue={issue} repoFull={repoFull} number={number} repoUrl={repoUrl} repo={details.repo} languages={details.languages} community={details.community} issues={details.issues} tab={tab} rate={rate} repoMissing={repoMissing} networkFailed={networkFailed} onRetry={onRetry} onOpenPerson={onOpenPerson} onOpenClaims={onOpenClaims} onLearn={onLearn} onTab={onTab} onPickSibling={onPickSibling} />
}

function DrawerBackControl({ depth, ownerLogin, onBack }: { depth: number; ownerLogin: string; onBack: () => void }) {
  if (depth <= 1) return <Avatar login={ownerLogin} size={44} className="mt-0.5 rounded-lg" />
  return <button type="button" onClick={onBack} aria-label={depth > 2 ? "Back" : "Back to the issue"} className={CLOSE_BTN}><ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2} /></button>
}

function IssueDetailsDrawer({ issue, open, stack, dir, tab, onClose, onNavigate, onBack, onTab, onDraftProposal, onSwitchIssue, onCloseAutoFocus }: {
  issue: Issue | null; open: boolean; stack: DrawerView[]; dir: "fwd" | "back" | null; tab: RepoTab | null; onClose: () => void; onNavigate: (view: DrawerView) => void; onBack: () => void; onTab: (t: RepoTab) => void; onDraftProposal: (issue: Issue) => void; onSwitchIssue: (issue: Issue) => void; onCloseAutoFocus: (e: Event) => void
}) {
  const repoFull = issue ? repoName(issue.repository_url) : null
  const number = issue ? issueNumber(issue.html_url) : null
  const { details, reload } = useRepoDetails(repoFull)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const headRef = useRef<HTMLDivElement | null>(null)
  const rootScroll = useRef(0)
  const lastNav = useRef({ id: 0, depth: 1 })
  const view = stack[stack.length - 1]
  const depth = stack.length
  const viewId = viewParam(view) ?? "root"
  const issueId = issue?.id ?? 0

  useLayoutEffect(() => { if (!open) rootScroll.current = 0 }, [open])
  useLayoutEffect(() => { const element = scrollRef.current; if (element) element.scrollTop = viewId === "root" ? rootScroll.current : 0 }, [viewId, issueId])
  useEffect(() => {
    const last = lastNav.current
    if (issueId && last.id === issueId && last.depth !== depth) headRef.current?.focus({ preventScroll: true })
    lastNav.current = { id: issueId, depth }
  }, [issueId, depth])

  if (!issue || !repoFull) return null

  const { repo, languages, community, issues } = details
  const [owner, name] = splitRepo(repoFull)
  const ownerLogin = owner.replace(/\/$/, "")
  const verified = VERIFIED_REPOS.has(repoFull.toLowerCase())
  const repoUrl = (repo.status === "ok" && repo.data.htmlUrl) || `https://github.com/${repoFull}`
  const failed = [repo, languages, community, issues].flatMap((part) => part.status === "error" ? [part] : [])
  const rate = failed.find((part) => part.reason === "rate")
  const repoMissing = repo.status === "error" && repo.reason === "missing"
  const networkFailed = failed.some((part) => part.reason === "network")
  function go(next: DrawerView) { if (view.kind === "root") rootScroll.current = scrollRef.current?.scrollTop ?? 0; onNavigate(next) }
  const openPerson = (login: string) => go({ kind: "person", login })
  const learn = (id: LearnId) => go({ kind: "learn", id })
  // A function declaration is hoisted above the null check at the top, so it must not read `issue` itself.
  const current = issue
  function pickSibling(next: Issue) {
    rootScroll.current = 0
    onSwitchIssue({ ...next, isActiveRepo: current.isActiveRepo, repoLastActivityAt: current.repoLastActivityAt, repoMerge: current.repoMerge, matchedLanguage: current.matchedLanguage, language: current.language })
  }

  return <Sheet open={open} onOpenChange={(next) => !next && onClose()}><SheetContent side="right" showCloseButton={false} onCloseAutoFocus={onCloseAutoFocus} onEscapeKeyDown={(event) => { if (depth > 1) { event.preventDefault(); onBack() } }} className="hunt-sheet hunt-detail-drawer z-[1000] flex flex-col gap-0 border-l border-white/10 bg-[#0b0b0b] p-0"><SheetHeader className="shrink-0 gap-0 border-b border-white/[0.07] p-0 text-left"><div className="flex items-start gap-3 px-4 py-3.5 min-[512px]:gap-3.5 min-[512px]:px-6 min-[512px]:py-4"><DrawerBackControl depth={depth} ownerLogin={ownerLogin} onBack={onBack} /><div ref={headRef} tabIndex={-1} className="min-w-0 flex-1 pt-0.5 outline-none"><SheetTitle className="flex min-w-0 items-center gap-1.5 font-mono text-[15px] font-semibold leading-tight text-white"><DrawerHeaderTitle view={view} repoUrl={repoUrl} owner={owner} name={name} verified={verified} /></SheetTitle><SheetDescription className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-neutral-400"><DrawerHeaderDescription view={view} repo={repo} name={name} number={number} /></SheetDescription></div><SheetClose asChild><button type="button" aria-label="Close details" className={CLOSE_BTN}><X className="h-[18px] w-[18px]" strokeWidth={2} /></button></SheetClose></div></SheetHeader><div ref={scrollRef} className="hunt-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"><div key={`${issueId}:${depth}:${viewId}`} className={dir === "back" ? "hunt-view-back" : dir === "fwd" ? "hunt-view-fwd" : undefined}><DrawerViewContent view={view} issue={issue} repoFull={repoFull} number={number} repoUrl={repoUrl} details={details} tab={tab} rate={rate} repoMissing={repoMissing} networkFailed={networkFailed} onRetry={reload} onOpenPerson={openPerson} onOpenClaims={() => go({ kind: "claims" })} onLearn={learn} onTab={onTab} onPickSibling={pickSibling} /></div></div><div className="shrink-0 border-t border-white/[0.07] bg-[#0b0b0b] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 min-[512px]:px-6"><div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" onClick={() => onDraftProposal(issue)} className={OUTLINE_BTN}><PenLine className="h-4 w-4" strokeWidth={2} />Draft proposal</Button><Button asChild variant="outline" className={cn(OUTLINE_BTN, "max-[374px]:gap-1.5")}><a href={`/gitlense?url=${encodeURIComponent(issue.html_url)}`} target="_blank" rel="noopener noreferrer"><Telescope aria-hidden="true" className="h-4 w-4" strokeWidth={2} /><span><span className="max-[359px]:sr-only">Open in </span>GitLense</span><ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 text-neutral-400" strokeWidth={2.25} /><span className="sr-only"> (opens in a new tab)</span></a></Button><Button asChild className={cn(LIME_BTN, "col-span-2")}><a href={issue.html_url} target="_blank" rel="noopener noreferrer">Open on GitHub<ArrowUpRight className="h-4 w-4" strokeWidth={2.25} /><span className="sr-only"> (opens in a new tab)</span></a></Button></div><p className="mt-2.5 hidden text-[11.5px] leading-snug text-neutral-400 min-[512px]:block">Deeper repo analysis: contributors, commits and releases. Opens in a new tab with this issue filled in.</p></div></SheetContent></Sheet>
}

// ────────────────────────────────────────────────────────────────────────────
// Data loading and sorting
// ────────────────────────────────────────────────────────────────────────────

/** Friendly text for the few machine codes the issues route answers with. Anything else is shown as the server wrote it. */
const KNOWN_ERRORS: Record<string, string> = {
  needs_github_connect: "Connect your GitHub account to search for issues.",
  Unauthorized: "Your session has ended. Sign in again to search for issues.",
  "Rate limit reached.": "GitHub is limiting searches right now. Wait a minute, then try again.",
  "GitHub API error": "GitHub did not answer this search. Try again in a moment.",
  "Failed to fetch issues": "Something went wrong while searching. Try again in a moment.",
}

/**
 * Reads the issues route. A search streams events (what it is doing as it does it) and ends with the result; a
 * failure before the stream starts is ordinary JSON, so both shapes are handled.
 */
async function readIssues(res: Response, onEvent?: (ev: Record<string, unknown>) => void): Promise<{ items: Issue[]; hasMore: boolean | null; partial: boolean }> {
  const fail = (message: unknown): never => {
    const text = asStr(message)
    throw new ApiError((text && KNOWN_ERRORS[text]) || text || GENERIC_ERROR)
  }
  const streamed = (res.headers.get("content-type") ?? "").includes("ndjson") && res.body
  if (!streamed) {
    const data: unknown = await res.json().catch(() => null)
    const obj = isObj(data) ? data : {}
    if (!res.ok) fail(obj.error)
    return { items: asArr(obj.items) as Issue[], hasMore: typeof obj.hasMore === "boolean" ? obj.hasMore : null, partial: obj.partial === true }
  }

  const out: { items: Issue[] | null; hasMore: boolean | null; partial: boolean } = { items: null, hasMore: null, partial: false }
  const handle = (line: string) => {
    if (!line.trim()) return
    let ev: unknown
    try {
      ev = JSON.parse(line)
    } catch {
      return
    }
    if (!isObj(ev)) return
    if (ev.t === "result") {
      out.items = asArr(ev.items) as Issue[]
      out.hasMore = typeof ev.hasMore === "boolean" ? ev.hasMore : null
      out.partial = ev.partial === true
    } else if (ev.t === "error") {
      fail(ev.error)
    } else {
      onEvent?.(ev)
    }
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    lines.forEach(handle)
  }
  handle(buffer + decoder.decode())
  if (!out.items) fail(null)
  return { items: out.items ?? [], hasMore: out.hasMore, partial: out.partial }
}

const byNewest = (a: Issue, b: Issue) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
const reactionsOf = (i: Issue) => i.reactions?.total_count ?? 0
const lastTouched = (i: Issue) => new Date(i.updated_at ?? i.created_at).getTime()

/** What each sort measures, as a number where more is better. null means the issue has nothing to measure there, and it goes last. */
const SCORES: Record<SortBy, (i: Issue) => number | null> = {
  newest: (i) => new Date(i.created_at).getTime(),
  updated: lastTouched,
  "least-commented": (i) => -i.comments,
  "most-commented": (i) => i.comments,
  "most-reactions": reactionsOf,
  unassigned: (i) => ((i.assignees?.length ?? 0) > 0 ? 0 : 1),
  // A repo with too little history has no merge rate or time, so it goes last. A bounty with no stated amount goes above issues with no bounty.
  "best-odds": (i) => rateOf(i.repoMerge),
  // Only with enough history behind it: two quick merges out of three pull requests is not a speed to rank a repository by.
  "fastest-merge": (i) => (i.repoMerge && i.repoMerge.odds !== null && typeof i.repoMerge.medianHours === "number" ? -i.repoMerge.medianHours : null),
  bounty: (i) => {
    const bounty = bountyFor(i)
    return bounty ? (bounty.value ?? 0) : null
  },
}

const cmpScore = (a: number | null, b: number | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : b - a)

/** Where each issue stands on one sort, 0 for the best. Issues with the same score share a place. */
function placesOn(list: Issue[], key: SortBy): Map<Issue, number> {
  const score = SCORES[key]
  const scored = list.map((issue) => ({ issue, value: score(issue) })).sort((a, b) => cmpScore(a.value, b.value))
  const out = new Map<Issue, number>()
  let place = 0
  scored.forEach((row, i) => {
    if (i > 0 && row.value !== scored[i - 1].value) place = i
    out.set(row.issue, place)
  })
  return out
}

/**
 * One sort orders by its own number, newest first on a tie. With several, every issue gets a place on each one, the places are
 * added up and the lowest total comes first, so an issue has to do well on all of them. A tie goes to the first sort picked, then
 * to the newest.
 */
function sortList(list: Issue[], keys: SortBy[]): Issue[] {
  if (keys.length === 0) return [...list]
  const first = SCORES[keys[0]]
  if (keys.length === 1) return [...list].sort((a, b) => cmpScore(first(a), first(b)) || byNewest(a, b))
  const places = keys.map((key) => placesOn(list, key))
  const total = (i: Issue) => places.reduce((sum, p) => sum + (p.get(i) ?? 0), 0)
  return [...list].sort((a, b) => total(a) - total(b) || cmpScore(first(a), first(b)) || byNewest(a, b))
}

/** Sorts what is loaded. With several stacks, each is sorted on its own and then dealt out in turn, so none of them takes over the top. */
function sortIssues(list: Issue[], keys: SortBy[], interleave: boolean) {
  if (!interleave) return sortList(list, keys)
  const lanes = new Map<string, Issue[]>()
  for (const issue of list) {
    const key = stackOf(issue)
    const lane = lanes.get(key)
    if (lane) lane.push(issue)
    else lanes.set(key, [issue])
  }
  const sorted = [...lanes.values()].map((lane) => sortList(lane, keys))
  const out: Issue[] = []
  for (let i = 0, n = Math.max(0, ...sorted.map((l) => l.length)); i < n; i++) for (const lane of sorted) if (lane[i]) out.push(lane[i])
  return out
}

/** The same plain comment the server falls back to. It claims nothing about the person posting it. */
function fallbackComment(issue: Issue) {
  const n = issueNumber(issue.html_url)
  const ref = n !== null ? `#${n}` : "this issue"
  const assignee = claimSignals(issue).assignees[0]
  if (assignee) {
    return `Hi! I came across ${ref} and I'd like to help. I see it is assigned to ${assignee}. Are you still working on it? If not, I'd be glad to take it over, or to split the work if you'd like a hand.`
  }
  const about = issue.title.length > 90 ? `${issue.title.slice(0, 87).trimEnd()}...` : issue.title
  return `Hi! I'd like to work on ${ref} ("${about}"). Is it still open for contributions? If so, I'll start by reproducing the problem and then open a small, focused pull request. Happy to follow any guidelines you have.`
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Which issue this is, as an address can say it. null when the link has no issue number. */
function refOf(issue: Issue): { repo: string; number: number } | null {
  const number = issueNumber(issue.html_url)
  return number === null ? null : { repo: repoName(issue.repository_url), number }
}

/**
 * A link that arrives with an issue in it becomes two history entries: the page without the panel, then the page with it.
 * That makes it behave like one you opened yourself: Back closes the panel, and so does the X.
 */
function normalizeDeepLink(u: UrlState) {
  const { pathname, hash } = window.location
  const at = (query: string) => `${pathname}${query ? `?${query}` : ""}${hash}`
  window.history.replaceState(window.history.state, "", at(writeUrl({ ...u, drawer: null })))
  window.history.pushState({ huntDepth: 1 }, "", at(writeUrl(u)))
}

/** The level to offer when a search finds nothing: the next one down for the hard ends, the common one otherwise. */
const FALLBACK_LEVEL: Record<Difficulty, Difficulty> = { easy: "medium", medium: "easy", hard: "medium", extreme: "hard" }

// ────────────────────────────────────────────────────────────────────────────
// Page state, one hook per job
// ────────────────────────────────────────────────────────────────────────────
// Keep the calls in this order (feed, then the details panel and address bar): it is the order the effects ran in
// before they were split out of the page.

/** The claiming comments: which row has its box open, and what each box says. */
function useProposals() {
  const [openProposalId, setOpenProposalId] = useState<number | null>(null)
  const [proposals, setProposals] = useState<Record<number, Proposal>>({})

  // The plain template is in the box at once, so nobody waits on the AI. If a draft arrives and the text is still untouched, it replaces the template.
  async function generateProposal(issue: Issue) {
    const id = issue.id
    setProposals((prev) => ({ ...prev, [id]: { text: prev[id]?.text ?? fallbackComment(issue), source: prev[id]?.source ?? "template", waiting: true, edited: false } }))
    let draft: string | null = null
    let why: ProposalWhy = "unavailable"
    try {
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: issue.title,
          repo: repoName(issue.repository_url),
          number: issueNumber(issue.html_url),
          labels: (issue.labels ?? []).map((l) => l.name),
          assignees: claimSignals(issue).assignees,
          body: plainExcerpt(issue.body, 1000),
        }),
      })
      const data: unknown = res.ok ? await res.json().catch(() => null) : null
      if (isObj(data)) {
        const text = asStr(data.proposal)
        if (data.source === "ai" && text?.trim()) {
          draft = text
          window.dispatchEvent(new CustomEvent("usage:updated"))
        } else if (data.reason === "timeout" || data.reason === "rejected") why = data.reason
      }
    } catch {
      // keep the template
    }
    setProposals((prev) => {
      const cur = prev[id]
      if (!cur) return prev
      const fresh = draft !== null && !cur.edited ? draft : null
      return { ...prev, [id]: { ...cur, text: fresh ?? cur.text, source: fresh !== null ? "ai" : cur.source, waiting: false, why: draft === null ? why : undefined } }
    })
  }

  function openProposal(issue: Issue) {
    setOpenProposalId(issue.id)
    if (!proposals[issue.id]) void generateProposal(issue)
    // The box unfolds under its row, which on a phone is often below the screen: bring it into view once it has opened.
    window.setTimeout(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      document.getElementById(`proposal-${issue.id}`)?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" })
    }, 520)
  }

  function toggleProposal(issue: Issue) {
    if (openProposalId === issue.id) setOpenProposalId(null)
    else openProposal(issue)
  }

  /** The person typed in the box: the text is theirs from now on, so an AI draft never replaces it. */
  function editProposal(id: number, text: string) {
    setProposals((prev) => ({ ...prev, [id]: { ...prev[id], text, edited: true } }))
  }

  const closeProposal = useCallback(() => setOpenProposalId(null), [])

  return { openId: openProposalId, byIssue: proposals, generate: generateProposal, open: openProposal, toggle: toggleProposal, edit: editProposal, close: closeProposal }
}

type ProposalDrafts = ReturnType<typeof useProposals>

/** What a search needs from the page: the form it runs with, and where to scroll and say things. */
interface FeedInputs {
  picks: string[]
  difficulty: Difficulty
  bounty: boolean
  /** The scrolling page, so a new search starts at the top. */
  mainRef: RefObject<HTMLElement | null>
  setNotice: (notice: string | null) => void
}

/** The issues themselves: running a search or loading the next page, and the state that goes with it. */
function useIssueFeed({ picks, difficulty, bounty: bountyOnly, mainRef, setNotice }: FeedInputs) {
  const [issues, setIssues] = useState<Issue[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const pageRef = useRef(1)
  const [done, setDone] = useState(false)
  const [partial, setPartial] = useState(false)
  const [searched, setSearched] = useState(false)
  const [searchRun, setSearchRun] = useState(0)
  const [progress, setProgress] = useState<ProgressState | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const requestRef = useRef(0)
  const lastRequestRef = useRef<FetchOptions | null>(null)

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  /** Takes what is on screen away, and stops a search that is running, so a new one starts from a clean page. */
  const resetFeed = useCallback(() => {
    abortRef.current?.abort()
    setSearched(false)
    setIssues([])
    setPartial(false)
    setError(null)
    setLoadMoreError(null)
    setProgress(null)
  }, [])

  async function fetchIssues(opts: FetchOptions = {}) {
    const p = opts.page ?? 1
    const reset = opts.reset ?? p === 1
    const diff = opts.difficulty ?? difficulty
    const bounty = opts.bounty ?? bountyOnly
    const chosen = opts.picks ?? picks
    if (chosen.length === 0) return
    lastRequestRef.current = { page: p, reset, difficulty: diff, bounty, picks: chosen }

    // Only the newest request is allowed to touch state: it takes the next number and raises its own flag together,
    // and its `finally` lowers the flags only while that number is still the latest.
    const request = ++requestRef.current
    if (reset) setLoading(true)
    else setLoadingMore(true)

    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl

    if (reset) {
      setError(null)
      setLoadMoreError(null)
      setProgress(null)
      setNotice(null)
      setSearchRun((n) => n + 1)
      mainRef.current?.scrollTo({ top: 0 })
    } else {
      setLoadMoreError(null)
    }

    try {
      const params = new URLSearchParams({ difficulty: diff, page: String(p), bounty: String(bounty) })
      params.set("language", chosen.join(",").toLowerCase())
      if (reset) params.set("stream", "1")
      const res = await fetch(`/api/issues?${params.toString()}`, { signal: ctrl.signal })
      const data = await readIssues(res, reset ? (ev) => setProgress((prev) => applyProgress(prev, ev)) : undefined)
      if (ctrl.signal.aborted) return
      const fetched = data.items.filter((i) => i.repository_url)
      window.dispatchEvent(new CustomEvent("usage:updated"))
      if (reset) {
        setIssues(fetched)
      } else {
        setIssues((prev) => {
          const seen = new Set(prev.map((i) => i.id))
          return [...prev, ...fetched.filter((i) => !seen.has(i.id))]
        })
      }
      setDone(data.hasMore === null ? fetched.length < PAGE_SIZE : !data.hasMore)
      setPartial((was) => (reset ? data.partial : was || data.partial))
      pageRef.current = p
      setSearched(true)
    } catch (err) {
      if (ctrl.signal.aborted) return
      const message = err instanceof ApiError ? err.message : GENERIC_ERROR
      if (reset) {
        setIssues([])
        setSearched(false)
        setError(message)
      } else {
        setLoadMoreError(message)
      }
    } finally {
      if (request === requestRef.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }

  function loadMore() {
    void fetchIssues({ page: pageRef.current + 1 })
  }
  function retry() {
    if (lastRequestRef.current) void fetchIssues(lastRequestRef.current)
  }
  function searchAgain() {
    if (lastRequestRef.current) void fetchIssues({ ...lastRequestRef.current, page: 1, reset: true })
  }

  return { issues, setIssues, loading, loadingMore, error, loadMoreError, done, partial, searched, progress, searchRun, lastRequestRef, resetFeed, fetchIssues, loadMore, retry, searchAgain }
}

/** What the details panel needs from the page: the form (to keep the address in step with it) and a way to change it. */
interface DrawerInputs {
  /** The form as the address bar shows it. */
  form: Omit<UrlState, "drawer">
  setPicks: (v: string[]) => void
  setDifficulty: (v: Difficulty) => void
  setBountyOnly: (v: boolean) => void
  setActiveOnly: (v: boolean) => void
  setSortBy: Dispatch<SetStateAction<SortBy[]>>
  setOnly: (v: string | null) => void
  setNotice: (v: string | null) => void
  resetForNewFilters: () => void
}

/** The issue details panel, and the address bar that follows it (and the form) both ways. */
function useIssueDrawer({ form, setPicks, setDifficulty, setBountyOnly, setActiveOnly, setSortBy, setOnly, setNotice, resetForNewFilters }: DrawerInputs) {
  const { picks, difficulty, bounty: bountyOnly, active: activeOnly, sort: sortBy, only } = form
  const [detail, setDetail] = useState<Issue | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [stack, setStack] = useState<DrawerView[]>(ROOT_STACK)
  const [dir, setDir] = useState<"fwd" | "back" | null>(null)
  const [repoTab, setRepoTab] = useState<RepoTab | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const urlReadyRef = useRef(false)

  // ── The address bar ──
  // The page keeps its place in the URL. Filters, sort and the stack focus edit the current history entry, so Back is not
  // a pile of toggles. Opening the panel and moving around inside it add entries, so Back closes it or steps out of a view.
  // Every pushed entry remembers how deep it is (`huntDepth`), which is how the X can unwind them all in one go.
  const seenIssues = useRef(new Map<string, Issue>())
  const flight = useRef(0)
  /** The issue an address names while it is still being fetched. Until it arrives, form changes must keep it in the address. */
  const pendingLink = useRef<DrawerRef | null>(null)
  const live = useRef({ picks, difficulty, bounty: bountyOnly, active: activeOnly, depth: 1, open: false })
  useEffect(() => {
    live.current = { picks, difficulty, bounty: bountyOnly, active: activeOnly, depth: stack.length, open: detailOpen }
  })

  const remember = useCallback((issue: Issue) => {
    const ref = refOf(issue)
    if (ref) seenIssues.current.set(`${ref.repo}/${ref.number}`.toLowerCase(), issue)
  }, [])

  /** Puts the page's state in the address bar. "replace" edits the current entry, "push" adds one. */
  function writeHistory(mode: "push" | "replace", drawer: DrawerRef | null) {
    const query = writeUrl({ picks, difficulty, bounty: bountyOnly, active: activeOnly, sort: sortBy, only, drawer })
    const { pathname, search, hash } = window.location
    const next = `${pathname}${query ? `?${query}` : ""}${hash}`
    if (next === `${pathname}${search}${hash}`) return
    if (mode === "push") {
      const here: unknown = window.history.state?.huntDepth
      window.history.pushState({ huntDepth: drawer ? (typeof here === "number" ? here : 0) + 1 : 0 }, "", next)
    } else {
      window.history.replaceState(window.history.state, "", next)
    }
  }

  /** Shows the issue an address names. It knows it already when the panel showed it before, and asks GitHub (one request) when it does not. */
  const applyDrawer = useCallback(
    (d: DrawerRef | null, from: "link" | "history") => {
      const mine = ++flight.current
      pendingLink.current = null
      if (!d) {
        setDetailOpen(false)
        return
      }
      const nextStack = d.view ? [...ROOT_STACK, d.view] : ROOT_STACK
      const show = (issue: Issue) => {
        remember(issue)
        if (from === "link" && typeof window.history.state?.huntDepth !== "number") normalizeDeepLink({ ...readUrl(window.location.search), drawer: d })
        const was = live.current
        setDir(from === "history" && was.open ? (nextStack.length < was.depth ? "back" : "fwd") : null)
        setDetail(issue)
        setStack(nextStack)
        setRepoTab(d.tab)
        setDetailOpen(true)
      }
      const known = seenIssues.current.get(`${d.repo}/${d.number}`.toLowerCase())
      if (known) {
        show(known)
        return
      }
      pendingLink.current = d
      void ghGet(`/repos/${d.repo}/issues/${d.number}`, parseOpenIssue).then((r) => {
        if (mine !== flight.current) return
        pendingLink.current = null
        if (r.ok && r.data) {
          show(r.data)
          return
        }
        setNotice(
          !r.ok && r.reason === "rate"
            ? "GitHub's limit was reached, so the issue in that link can't open right now. Try again in a little while."
            : !r.ok && r.reason === "network"
              ? "Couldn't reach GitHub to open the issue in that link."
              : "That issue isn't open any more, or the link is wrong."
        )
        const { pathname, hash } = window.location
        const query = writeUrl({ ...readUrl(window.location.search), drawer: null })
        window.history.replaceState(window.history.state, "", `${pathname}${query ? `?${query}` : ""}${hash}`)
      })
    },
    [remember, setNotice]
  )

  // A link fills in the page: stack, level, switches, sort, and the issue it names. It never starts a search by itself,
  // so a link cannot spend anyone's quota. This waits a tick, so the first paint matches the server's.
  useEffect(() => {
    let ignore = false
    const u = readUrl(window.location.search)
    queueMicrotask(() => {
      if (ignore) return
      if (recipeToSearch(u) !== "") {
        setPicks(u.picks)
        setDifficulty(u.difficulty)
        setBountyOnly(u.bounty)
        setActiveOnly(u.active)
        setNotice("Filled in from the link. Press Search to run it.")
      }
      setSortBy((prev) => (sameList(prev, u.sort) ? prev : u.sort))
      setOnly(u.only)
      urlReadyRef.current = true
      applyDrawer(u.drawer, "link")
    })
    return () => {
      ignore = true
    }
  }, [applyDrawer, setPicks, setDifficulty, setBountyOnly, setActiveOnly, setSortBy, setOnly, setNotice])

  // Reads the newest applyDrawer when Back or Forward fires, so a new applyDrawer never re-adds the listener below.
  const onApplyDrawer = useEffectEvent(applyDrawer)

  // Back and Forward: the address is the truth, so the page follows it.
  useEffect(() => {
    function onPop() {
      const u = readUrl(window.location.search)
      const was = live.current
      if (!sameList(u.picks, was.picks) || u.difficulty !== was.difficulty || u.bounty !== was.bounty || u.active !== was.active) {
        setPicks(u.picks)
        setDifficulty(u.difficulty)
        setBountyOnly(u.bounty)
        setActiveOnly(u.active)
        resetForNewFilters()
      }
      setSortBy((prev) => (sameList(prev, u.sort) ? prev : u.sort))
      setOnly(u.only)
      onApplyDrawer(u.drawer, "history")
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [resetForNewFilters, setPicks, setDifficulty, setBountyOnly, setActiveOnly, setSortBy, setOnly])

  // Form changes edit the current entry. The panel's own state is left out on purpose: opening, closing and moving
  // around in it write their own entries, and re-writing the address when it closes would undo the Back they just did.
  useEffect(() => {
    if (!urlReadyRef.current) return
    const ref = detailOpen && detail ? refOf(detail) : null
    const top = stack[stack.length - 1]
    writeHistory("replace", pendingLink.current ?? (ref && { ...ref, view: top.kind === "root" ? null : top, tab: repoTab }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks, difficulty, bountyOnly, activeOnly, sortBy, only, repoTab])

  function openDetails(issue: Issue, trigger: HTMLElement, start: DrawerView | null = null) {
    openerRef.current = trigger
    remember(issue)
    const views: DrawerView[] = start ? [...ROOT_STACK, start] : ROOT_STACK
    setDetail(issue)
    setStack(views)
    setDir(null)
    setRepoTab(null)
    setDetailOpen(true)
    const ref = refOf(issue)
    if (!ref) return
    writeHistory("push", { ...ref, view: null, tab: null })
    // A view opened straight from a row or the claim box still has "the issue" one step back, in the history too.
    if (views.length > 1) writeHistory("push", { ...ref, view: views[1], tab: null })
  }

  function navigate(view: DrawerView) {
    setDir("fwd")
    setStack((s) => [...s, view])
    const ref = detail && refOf(detail)
    if (ref) writeHistory("push", { ...ref, view, tab: repoTab })
  }

  function navBack() {
    if (stack.length < 2) return
    setDir("back")
    const depth: unknown = window.history.state?.huntDepth
    if (typeof depth === "number" && depth > 1) {
      // The panel's own back arrow is the browser's Back: the popstate handler steps the panel out of the view.
      window.history.back()
      return
    }
    setStack((s) => s.slice(0, -1))
    const ref = detail && refOf(detail)
    const prev = stack[stack.length - 2]
    if (ref) writeHistory("replace", { ...ref, view: prev.kind === "root" ? null : prev, tab: repoTab })
  }

  function switchIssue(next: Issue) {
    remember(next)
    setDetail(next)
    setStack(ROOT_STACK)
    setDir("fwd")
    const ref = refOf(next)
    if (ref) writeHistory("push", { ...ref, view: null, tab: repoTab })
  }

  function closeDetails() {
    setDetailOpen(false)
    const depth: unknown = window.history.state?.huntDepth
    if (typeof depth === "number" && depth > 0) window.history.go(-depth)
    else writeHistory("replace", null)
  }

  return {
    /** Everything <IssueDetailsDrawer> needs except `onDraftProposal`, which also reaches into the list and the comment boxes. */
    props: {
      issue: detail,
      open: detailOpen,
      stack,
      dir,
      tab: repoTab,
      onClose: closeDetails,
      onNavigate: navigate,
      onBack: navBack,
      onTab: setRepoTab,
      onSwitchIssue: switchIssue,
      onCloseAutoFocus: (e: Event) => {
        // No <SheetTrigger> opened this drawer (any row can), so hand focus back to the row's title ourselves.
        e.preventDefault()
        openerRef.current?.focus()
      },
    },
    openDetails,
    closeDetails,
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Page sections
// ────────────────────────────────────────────────────────────────────────────

/** The filters as a right-hand drawer (tablets and up) or a bottom sheet (phones). The Filters buttons are its triggers. */
function FiltersSheetContent({ wide, filterProps }: { wide: boolean; filterProps: Omit<FiltersPanelProps, "variant"> }) {
  return (
    <SheetContent
      side={wide ? "right" : "bottom"}
      showCloseButton={false}
      className={cn("hunt-sheet z-[1000] flex flex-col gap-0 border-white/10 bg-[#0b0b0b] p-0", wide ? "hunt-filters-drawer" : "max-h-[calc(88dvh/var(--hz))] rounded-t-2xl")}
    >
      {!wide && <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-neutral-700" />}
      <SheetHeader className={cn("shrink-0 gap-0 px-5 text-left", wide ? "border-b border-white/[0.06]" : "pb-1 pt-2")}>
        <div className={cn("flex items-center justify-between gap-3", wide ? "h-16" : "h-12")}>
          <SheetTitle className="flex items-center gap-2 text-[15px] font-semibold text-neutral-100">
            <SlidersHorizontal className="h-4 w-4 text-neutral-400" strokeWidth={2} />
            Filters
          </SheetTitle>
          <SheetClose asChild>
            <button type="button" aria-label="Close filters" className={CLOSE_BTN}>
              <X className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
          </SheetClose>
        </div>
        <SheetDescription className="sr-only">Choose your stack, difficulty and options, then search for issues.</SheetDescription>
      </SheetHeader>
      <FiltersPanel variant="sheet" {...filterProps} />
    </SheetContent>
  )
}

/** The list is empty because the stack you narrowed it to has nothing among what is loaded. */
function HiddenByStackPanel({
  only,
  loaded,
  done,
  loadingMore,
  onShowAll,
  onLoadMore,
}: {
  only: string
  /** How many issues are loaded, all of them in the other stacks. */
  loaded: number
  done: boolean
  loadingMore: boolean
  onShowAll: () => void
  onLoadMore: () => void
}) {
  return (
    <StatePanel
      role="status"
      icon={<Layers className="h-5 w-5" strokeWidth={2} />}
      title={`No ${only} issues loaded`}
      message={`The ${loaded} loaded ${loaded === 1 ? "issue belongs" : "issues belong"} to your other stacks.${done ? "" : " Load more to look further."}`}
    >
      <Button type="button" onClick={onShowAll} className={LIME_BTN}>
        Show all stacks
      </Button>
      {!done && (
        <Button type="button" variant="outline" disabled={loadingMore} onClick={onLoadMore} className={OUTLINE_BTN}>
          Load more issues
        </Button>
      )}
    </StatePanel>
  )
}

/** The list is empty because "Active repos only" is on and none of the loaded repos has recent merged PRs. */
function HiddenByActivePanel({ found, onShow }: { found: number; onShow: () => void }) {
  return (
    <StatePanel
      role="status"
      icon={<Zap className="h-5 w-5" strokeWidth={2} />}
      title="Hidden by “Active repos only”"
      message={`${found} ${found === 1 ? "issue was" : "issues were"} found, but ${found === 1 ? "its repo has" : "their repos have"} no recent merged PRs.`}
    >
      <Button type="button" onClick={onShow} className={LIME_BTN}>
        Show {found === 1 ? "it" : "them"}
      </Button>
    </StatePanel>
  )
}

/** The search found nothing: offer the next level down, unpaid issues, or another stack. */
function NoMatchPanel({
  difficulty,
  target,
  bountyOnly,
  onTryLevel,
  onIncludeUnpaid,
  onChangeStack,
}: {
  difficulty: Difficulty
  /** The picked stacks, as a sentence part. */
  target: string
  bountyOnly: boolean
  onTryLevel: (next: Difficulty) => void
  onIncludeUnpaid: () => void
  onChangeStack: () => void
}) {
  return (
    <StatePanel
      role="status"
      icon={<Search className="h-5 w-5" strokeWidth={2} />}
      title="No issues matched"
      message={`No open ${DIFF[difficulty].label} issues turned up for ${target}. Try another level or stack.`}
    >
      <Button type="button" variant="outline" className={OUTLINE_BTN} onClick={() => onTryLevel(FALLBACK_LEVEL[difficulty])}>
        <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", DIFF[FALLBACK_LEVEL[difficulty]].dot)} />
        Try {DIFF[FALLBACK_LEVEL[difficulty]].label}
      </Button>
      {bountyOnly && (
        <Button type="button" variant="outline" className={OUTLINE_BTN} onClick={onIncludeUnpaid}>
          <Coins className="h-4 w-4" strokeWidth={2} />
          Include unpaid issues
        </Button>
      )}
      <Button type="button" variant="outline" className={OUTLINE_BTN} onClick={onChangeStack}>
        <Plus className="h-4 w-4" strokeWidth={2} />
        Change stack
      </Button>
    </StatePanel>
  )
}

/** One of the GitHub searches behind the list failed, so it may be missing issues. */
function PartialNotice({ onSearchAgain }: { onSearchAgain: () => void }) {
  return (
    <div
      role="status"
      className="mx-4 mb-3 mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-[13px] text-amber-100 min-[512px]:mx-0 min-[512px]:mt-0"
    >
      <span className="flex items-center gap-2">
        <AlertIcon className="h-4 w-4 shrink-0 text-amber-300" />
        One of the GitHub searches failed, so this list may be missing issues.
      </span>
      <button
        type="button"
        onClick={onSearchAgain}
        className="cursor-pointer rounded font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
      >
        Search again
      </button>
    </div>
  )
}

/** The issues, each row able to unfold its claiming-comment box. */
function IssueList({
  issues,
  showLanguage,
  loadingMore,
  drafts,
  copiedKey,
  copy,
  onOpenDetails,
}: {
  issues: Issue[]
  showLanguage: boolean
  loadingMore: boolean
  drafts: ProposalDrafts
  copiedKey: string | null
  copy: (key: string, text: string) => Promise<void>
  onOpenDetails: (issue: Issue, trigger: HTMLElement, start?: DrawerView | null) => void
}) {
  return (
    <ul className="relative divide-y divide-white/[0.05] overflow-hidden border-y border-white/[0.07] bg-[#0d0d0d] min-[512px]:rounded-xl min-[512px]:border">
      <AnimatePresence mode="popLayout">
        {issues.map((issue, i) => {
          const proposal = drafts.byIssue[issue.id]
          const open = drafts.openId === issue.id
          return (
            <IssueRow
              key={issue.id}
              issue={issue}
              index={i}
              showLanguage={showLanguage}
              copied={copiedKey === `repo:${issue.id}`}
              proposalOpen={open}
              onOpenDetails={onOpenDetails}
              onOpenComments={(it, trigger) => onOpenDetails(it, trigger, { kind: "claims" })}
              onCopyRepo={() => void copy(`repo:${issue.id}`, `https://github.com/${repoName(issue.repository_url)}`)}
              onToggleProposal={() => drafts.toggle(issue)}
            >
              {open && !issue.isLocked && proposal && (
                <Reveal key="proposal">
                  <ProposalPanel
                    issue={issue}
                    proposal={proposal}
                    copied={copiedKey === `proposal:${issue.id}`}
                    onChange={(v) => drafts.edit(issue.id, v)}
                    onCopy={() => void copy(`proposal:${issue.id}`, proposal.text)}
                    onRegenerate={() => void drafts.generate(issue)}
                    onLearn={(trigger) => onOpenDetails(issue, trigger, { kind: "learn", id: "claim" })}
                    onComments={(trigger) => onOpenDetails(issue, trigger, { kind: "claims" })}
                  />
                </Reveal>
              )}
            </IssueRow>
          )
        })}
      </AnimatePresence>
      {loadingMore && [0, 1].map((i) => <SkeletonRow key={`more-${i}`} i={i + 2} />)}
    </ul>
  )
}

/** Under the list: a failed "load more", the button for the next page, or where the results end. */
function ResultsFooter({
  loadMoreError,
  onRetry,
  done,
  loadingMore,
  count,
  onLoadMore,
}: {
  loadMoreError: string | null
  onRetry: () => void
  done: boolean
  loadingMore: boolean
  count: number
  onLoadMore: () => void
}) {
  return (
    <div className="px-4 py-5 min-[512px]:px-0">
      {loadMoreError && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3 text-[13px] text-rose-200"
        >
          <span className="flex items-center gap-2">
            <AlertIcon className="h-4 w-4 shrink-0 text-rose-400" />
            {loadMoreError}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            Try again
          </button>
        </div>
      )}
      {!done && !loadingMore && (
        <Button
          type="button"
          variant="outline"
          onClick={onLoadMore}
          className={cn(OUTLINE_BTN, "h-11 w-full border-dashed text-neutral-300")}
        >
          Load more issues
        </Button>
      )}
      {done && (
        <p className="text-center font-mono text-[12px] text-neutral-400">
          End of results · {count} {count === 1 ? "issue" : "issues"}
        </p>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Page
// ────────────────────────────────────────────────────────────────────────────


interface HuntDisplayState {
  view: "loading" | "error" | "landing" | "empty" | "list"
  toolbarMode: "loading" | "results" | "other"
  hiddenByStack: boolean
  hiddenByActive: boolean
  filterCount: number
}

function getHuntDisplayState({ loading, error, searched, count, only, activeOnly, issueCount, picks, difficulty, bountyOnly }: {
  loading: boolean; error: string | null; searched: boolean; count: number; only: string | null; activeOnly: boolean; issueCount: number; picks: string[]; difficulty: Difficulty; bountyOnly: boolean
}): HuntDisplayState {
  const hiddenByStack = only !== null && issueCount > 0 && count === 0
  const hiddenByActive = !hiddenByStack && activeOnly && issueCount > 0 && count === 0
  const view: HuntDisplayState["view"] = loading ? "loading" : error ? "error" : !searched ? "landing" : count === 0 ? "empty" : "list"
  const toolbarMode = view === "loading" ? "loading" : view === "list" || view === "empty" ? "results" : "other"
  const stackChanged = picks.length !== DEFAULT_PICKS.length || picks[0] !== DEFAULT_PICKS[0]
  const filterCount = Number(stackChanged) + Number(difficulty !== DEFAULT_DIFFICULTY) + Number(bountyOnly) + Number(activeOnly)
  return { view, toolbarMode, hiddenByStack, hiddenByActive, filterCount }
}

function HuntLoadingContent({ searchRun, progress, picks, searchTarget, difficulty, bountyOnly, onCancel }: { searchRun: number; progress: ProgressState | null; picks: string[]; searchTarget: string; difficulty: Difficulty; bountyOnly: boolean; onCancel: () => void }) {
  return <div className="mx-auto w-full max-w-[1440px] space-y-4 min-[512px]:px-6 min-[512px]:py-6"><SearchProgress key={searchRun} progress={progress} picks={picks} target={searchTarget} difficulty={difficulty} bounty={bountyOnly} onCancel={onCancel} /><ul aria-hidden="true" className="divide-y divide-white/[0.05] overflow-hidden border-y border-white/[0.07] bg-[#0d0d0d] min-[512px]:rounded-xl min-[512px]:border">{Array.from({ length: 4 }, (_, index) => <SkeletonRow key={index} i={index} />)}</ul></div>
}

function HuntSearchStatus({ view, error, retry, picks, difficulty, filterCount, notice, onOpenPicker, onSearch, onRunTemplate, searchRun, progress, searchTarget, bountyOnly, onCancel }: {
  view: HuntDisplayState["view"]; error: string | null; retry: () => void; picks: string[]; difficulty: Difficulty; filterCount: number; notice: string | null; onOpenPicker: () => void; onSearch: () => void; onRunTemplate: (template: Template) => void; searchRun: number; progress: ProgressState | null; searchTarget: string; bountyOnly: boolean; onCancel: () => void
}) {
  if (view === "loading") return <HuntLoadingContent searchRun={searchRun} progress={progress} picks={picks} searchTarget={searchTarget} difficulty={difficulty} bountyOnly={bountyOnly} onCancel={onCancel} />
  if (view === "error") return <StatePanel role="alert" tone="danger" icon={<AlertIcon className="h-5 w-5" />} title="Couldn't load issues" message={error}><Button type="button" onClick={retry} className={LIME_BTN}><RefreshCw className="h-4 w-4" strokeWidth={2} />Try again</Button></StatePanel>
  if (view === "landing") return <Landing picks={picks} difficulty={difficulty} filterCount={filterCount} notice={notice} onOpenPicker={onOpenPicker} onSearch={onSearch} onRunTemplate={onRunTemplate} />
  return null
}

function HuntEmptyContent({ view, hiddenByStack, hiddenByActive, only, issueCount, done, loadingMore, onShowAll, onLoadMore, onShowActive, difficulty, searchTarget, bountyOnly, onTryLevel, onIncludeUnpaid, onChangeStack }: {
  view: HuntDisplayState["view"]; hiddenByStack: boolean; hiddenByActive: boolean; only: string | null; issueCount: number; done: boolean; loadingMore: boolean; onShowAll: () => void; onLoadMore: () => void; onShowActive: () => void; difficulty: Difficulty; searchTarget: string; bountyOnly: boolean; onTryLevel: (next: Difficulty) => void; onIncludeUnpaid: () => void; onChangeStack: () => void
}) {
  if (view !== "empty") return null
  if (hiddenByStack && only !== null) return <HiddenByStackPanel only={only} loaded={issueCount} done={done} loadingMore={loadingMore} onShowAll={onShowAll} onLoadMore={onLoadMore} />
  if (hiddenByActive) return <HiddenByActivePanel found={issueCount} onShow={onShowActive} />
  return <NoMatchPanel difficulty={difficulty} target={searchTarget} bountyOnly={bountyOnly} onTryLevel={onTryLevel} onIncludeUnpaid={onIncludeUnpaid} onChangeStack={onChangeStack} />
}

function HuntResultsContent({ view, partial, searchAgain, sortedIssues, picks, loadingMore, drafts, copiedKey, copy, onOpenDetails, loadMoreError, retry, done, count, onLoadMore }: {
  view: HuntDisplayState["view"]; partial: boolean; searchAgain: () => void; sortedIssues: Issue[]; picks: string[]; loadingMore: boolean; drafts: ReturnType<typeof useProposals>; copiedKey: string | null; copy: (id: string, text: string) => Promise<void>; onOpenDetails: (issue: Issue, trigger: HTMLElement) => void; loadMoreError: string | null; retry: () => void; done: boolean; count: number; onLoadMore: () => void
}) {
  if (view !== "list") return null
  return <div className="mx-auto w-full max-w-[1440px] min-[512px]:px-6 min-[512px]:py-6">{partial && <PartialNotice onSearchAgain={searchAgain} />}<IssueList issues={sortedIssues} showLanguage={picks.length > 1} loadingMore={loadingMore} drafts={drafts} copiedKey={copiedKey} copy={copy} onOpenDetails={onOpenDetails} /><ResultsFooter loadMoreError={loadMoreError} onRetry={retry} done={done} loadingMore={loadingMore} count={count} onLoadMore={onLoadMore} /></div>
}

function HuntPageBody({ mainRef, scrolled, setScrolled, viewState, error, loading, loadingMore, count, difficulty, picks, bountyOnly, activeOnly, sortBy, setSortBy, onOpenPicker, stackCounts, only, setOnly, issues, retry, searchAgain, runSearch, runTemplate, notice, searchRun, progress, searchTarget, cancelSearch, partial, sortedIssues, drafts, copiedKey, copy, drawer, loadMoreError, done, loadMore, onSearchLevel, onSearchUnpaid, onShowActive }: {
  mainRef: RefObject<HTMLElement | null>; scrolled: boolean; setScrolled: (value: boolean) => void; viewState: HuntDisplayState; error: string | null; loading: boolean; loadingMore: boolean; count: number; difficulty: Difficulty; picks: string[]; bountyOnly: boolean; activeOnly: boolean; sortBy: SortBy[]; setSortBy: Dispatch<SetStateAction<SortBy[]>>; onOpenPicker: () => void; stackCounts: Record<string, number>; only: string | null; setOnly: (value: string | null) => void; issues: Issue[]; retry: () => void; searchAgain: () => void; runSearch: () => void; runTemplate: (template: Template) => void; notice: string | null; searchRun: number; progress: ProgressState | null; searchTarget: string; cancelSearch: () => void; partial: boolean; sortedIssues: Issue[]; drafts: ReturnType<typeof useProposals>; copiedKey: string | null; copy: (id: string, text: string) => Promise<void>; drawer: ReturnType<typeof useIssueDrawer>; loadMoreError: string | null; done: boolean; loadMore: () => void; onSearchLevel: (difficulty: Difficulty) => void; onSearchUnpaid: () => void; onShowActive: () => void
}) {
  return <main ref={mainRef} onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 4)} aria-busy={loading} className="hunt-scroll min-w-0 flex-1 overflow-y-auto overflow-x-hidden pb-[env(safe-area-inset-bottom,0px)]"><h1 className="sr-only min-[819px]:hidden">Hunt Issues</h1>{viewState.view !== "landing" && <ResultsToolbar scrolled={scrolled} busy={loading || loadingMore} mode={viewState.toolbarMode} count={count} filterCount={viewState.filterCount} difficulty={difficulty} picks={picks} bountyOnly={bountyOnly} activeOnly={activeOnly} sortBy={sortBy} onToggleSort={(key) => setSortBy((previous) => toggleSort(previous, key))} onClearSort={() => setSortBy(DEFAULT_SORT)} onOpenPicker={onOpenPicker} />}<HuntSearchStatus view={viewState.view} error={error} retry={retry} picks={picks} difficulty={difficulty} filterCount={viewState.filterCount} notice={notice} onOpenPicker={onOpenPicker} onSearch={runSearch} onRunTemplate={runTemplate} searchRun={searchRun} progress={progress} searchTarget={searchTarget} bountyOnly={bountyOnly} onCancel={cancelSearch} />{(viewState.view === "list" || viewState.view === "empty") && picks.length > 1 && issues.length > 0 && <div className="mx-auto w-full max-w-[1440px] px-4 pb-3 pt-4 min-[512px]:px-6 min-[512px]:pb-0 min-[512px]:pt-6"><StackSwitch picks={picks} counts={stackCounts} value={only} onChange={setOnly} /></div>}<HuntEmptyContent view={viewState.view} hiddenByStack={viewState.hiddenByStack} hiddenByActive={viewState.hiddenByActive} only={only} issueCount={issues.length} done={done} loadingMore={loadingMore} onShowAll={() => setOnly(null)} onLoadMore={loadMore} onShowActive={onShowActive} difficulty={difficulty} searchTarget={searchTarget} bountyOnly={bountyOnly} onTryLevel={onSearchLevel} onIncludeUnpaid={onSearchUnpaid} onChangeStack={onOpenPicker} /><HuntResultsContent view={viewState.view} partial={partial} searchAgain={searchAgain} sortedIssues={sortedIssues} picks={picks} loadingMore={loadingMore} drafts={drafts} copiedKey={copiedKey} copy={copy} onOpenDetails={drawer.openDetails} loadMoreError={loadMoreError} retry={retry} done={done} count={count} onLoadMore={loadMore} /></main>
}

// Makes the page look like 80% browser zoom at any window 512px wide or more (phones in portrait keep normal size). Set on <html> itself so no site stylesheet can override it, and
// removed when the page closes. --hz lets window-sized heights and widths be divided by the zoom (see HUNT_CSS).
const PAGE_ZOOM = 0.8
function usePageZoom() {
  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      if (window.innerWidth >= 512) {
        root.style.setProperty("zoom", String(PAGE_ZOOM), "important")
        root.style.setProperty("--hz", String(PAGE_ZOOM))
      } else {
        root.style.removeProperty("zoom")
        root.style.removeProperty("--hz")
      }
    }
    apply()
    window.addEventListener("resize", apply)
    return () => {
      window.removeEventListener("resize", apply)
      root.style.removeProperty("zoom")
      root.style.removeProperty("--hz")
    }
  }, [])
}

function HuntClient() {
  usePageZoom()
  const [picks, setPicks] = useState<string[]>(DEFAULT_PICKS)
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [sortBy, setSortBy] = useState<SortBy[]>(DEFAULT_SORT)
  /** One of the picked stacks the list is narrowed to (a label from `picks`), or null for all of them. */
  const [only, setOnly] = useState<string | null>(null)
  const [bountyOnly, setBountyOnly] = useState(false)
  const [activeOnly, setActiveOnly] = useState(false)
  const [copiedKey, copy] = useCopied()
  const [scrolled, setScrolled] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  // Tablets and up get filters as a right-hand drawer; phones get a bottom sheet.
  const wide = useMediaQuery("(min-width: 512px)")

  const mainRef = useRef<HTMLElement | null>(null)

  const drafts = useProposals()
  const { issues, setIssues, loading, loadingMore, error, loadMoreError, done, partial, searched, progress, searchRun, lastRequestRef, resetFeed, fetchIssues, loadMore, retry, searchAgain } = useIssueFeed({
    picks,
    difficulty,
    bounty: bountyOnly,
    mainRef,
    setNotice,
  })

  // A new search starts from a clean page. Sorting and "Active repos only" are client-side, so they never come through here.
  const closeProposal = drafts.close
  const resetForNewFilters = useCallback(() => {
    resetFeed()
    closeProposal()
    setNotice(null)
    setOnly(null)
  }, [resetFeed, closeProposal])

  const drawer = useIssueDrawer({
    form: { picks, difficulty, bounty: bountyOnly, active: activeOnly, sort: sortBy, only },
    setPicks,
    setDifficulty,
    setBountyOnly,
    setActiveOnly,
    setSortBy,
    setOnly,
    setNotice,
    resetForNewFilters,
  })

  const searchTarget = picks.length ? picks.join(", ") : "your stack"

  function changePicks(next: string[]) {
    setPicks(next)
    resetForNewFilters()
  }

  /** Stops the search that is running and goes back to the landing page with the stack and level still set. */
  function cancelSearch() {
    resetForNewFilters()
    setNotice("Search cancelled. Your stack and level are still set.")
    window.setTimeout(() => document.getElementById("hunt-hero-search")?.focus(), 0)
  }

  function resetFilters() {
    setPicks(DEFAULT_PICKS)
    setDifficulty(DEFAULT_DIFFICULTY)
    setBountyOnly(false)
    setActiveOnly(false)
    resetForNewFilters()
  }

  // The picker edits the stack live, but the results on screen only go once it closes, and only if the stack changed.
  function onPickerOpenChange(open: boolean) {
    setPickerOpen(open)
    const last = lastRequestRef.current?.picks
    if (!open && searched && last && !sameList(last, picks)) resetForNewFilters()
  }

  function draftFromDetails(issue: Issue) {
    drawer.closeDetails()
    // An issue picked from "Issues in this repo" isn't in the list yet; it joins it so its comment box has somewhere to open.
    if (!issues.some((i) => i.id === issue.id)) setIssues((prev) => [issue, ...prev])
    drafts.open(issue)
  }

  // "Active repos only" and the stack focus filter what is already loaded; sorting then deals the stacks out in turn.
  const pool = useMemo(() => (activeOnly ? issues.filter((i) => i.isActiveRepo !== false) : issues), [issues, activeOnly])
  const stackCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const i of pool) counts[stackOf(i)] = (counts[stackOf(i)] ?? 0) + 1
    return counts
  }, [pool])
  const sortedIssues = useMemo(() => {
    const lane = only ? stackKey(only) : null
    return sortIssues(lane ? pool.filter((i) => stackOf(i) === lane) : pool, sortBy, picks.length > 1)
  }, [pool, only, sortBy, picks.length])

  function runSearch() {
    void fetchIssues({ page: 1, reset: true })
    setFiltersOpen(false)
  }
  /** A starting point is its picks at Easy difficulty, with bounties off. The card says the same. */
  function runTemplate(t: Template) {
    setPicks(t.picks)
    setDifficulty("easy")
    setBountyOnly(false)
    setOnly(null)
    void fetchIssues({ page: 1, reset: true, picks: t.picks, difficulty: "easy", bounty: false })
  }
  function searchAnotherLevel(next: Difficulty) {
    setDifficulty(next)
    void fetchIssues({ page: 1, reset: true, difficulty: next })
  }
  function searchUnpaid() {
    setBountyOnly(false)
    void fetchIssues({ page: 1, reset: true, bounty: false })
  }

  const count = sortedIssues.length
  const viewState = getHuntDisplayState({ loading, error, searched, count, only, activeOnly, issueCount: issues.length, picks, difficulty, bountyOnly })

  const filterProps = {
    picks,
    setPicks: changePicks,
    onOpenPicker: () => setPickerOpen(true),
    difficulty,
    setDifficulty: (v: Difficulty) => {
      setDifficulty(v)
      resetForNewFilters()
    },
    bountyOnly,
    setBountyOnly: (v: boolean) => {
      setBountyOnly(v)
      resetForNewFilters()
    },
    activeOnly,
    setActiveOnly,
    loading,
    onSearch: runSearch,
    onReset: resetFilters,
    isDefault: viewState.filterCount === 0,
  }

  return (
    <TooltipProvider delayDuration={150}>
      {/* One Sheet for the filters; the Filters buttons (toolbar, hero) are its triggers. */}
      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <div
          className="hunt-root flex h-[calc(100dvh/var(--hz))] flex-col overflow-hidden bg-[#090909] text-neutral-200 antialiased"
          style={{ colorScheme: "dark" }}
        >
          <style>{HUNT_CSS}</style>

          <Navbar />

          <div className="flex min-h-0 flex-1 overflow-hidden">
            {/* Desktop sidebar */}
            <aside className="hidden w-[300px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0b0b0b] min-[819px]:flex">
              <FiltersPanel variant="sidebar" {...filterProps} />
            </aside>

            {/* Main */}
            <HuntPageBody mainRef={mainRef} scrolled={scrolled} setScrolled={setScrolled} viewState={viewState} error={error} loading={loading} loadingMore={loadingMore} count={count} difficulty={difficulty} picks={picks} bountyOnly={bountyOnly} activeOnly={activeOnly} sortBy={sortBy} setSortBy={setSortBy} onOpenPicker={() => setPickerOpen(true)} stackCounts={stackCounts} only={only} setOnly={setOnly} issues={issues} retry={retry} searchAgain={searchAgain} runSearch={runSearch} runTemplate={runTemplate} notice={notice} searchRun={searchRun} progress={progress} searchTarget={searchTarget} cancelSearch={cancelSearch} partial={partial} sortedIssues={sortedIssues} drafts={drafts} copiedKey={copiedKey} copy={copy} drawer={drawer} loadMoreError={loadMoreError} done={done} loadMore={loadMore} onSearchLevel={searchAnotherLevel} onSearchUnpaid={searchUnpaid} onShowActive={() => setActiveOnly(false)} />
          </div>
        </div>

        <FiltersSheetContent wide={wide} filterProps={filterProps} />
      </Sheet>

      <StackPicker open={pickerOpen} onOpenChange={onPickerOpenChange} picks={picks} onChange={setPicks} />

      <IssueDetailsDrawer {...drawer.props} onDraftProposal={draftFromDetails} />
    </TooltipProvider>
  )
}

// The root layout already provides the SessionProvider. Keeping a second
// provider here causes the auth state to rehydrate twice and can trigger the
// redirect loop users were seeing after a successful sign-in.
export default function Hunt() {
  return (
    <RequireAuth>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>
          <HuntClient />
        </LazyMotion>
      </MotionConfig>
    </RequireAuth>
  )
}