"use client"

import {
  Fragment,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import { SiGithub } from "react-icons/si"
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Boxes,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDot,
  ClipboardPaste,
  Clock,
  Code2,
  Compass,
  Copy,
  CornerDownLeft,
  CornerDownRight,
  Cpu,
  Database,
  ExternalLink,
  FileCode2,
  FileSearch,
  FlaskConical,
  FolderTree,
  GitFork,
  GitMerge,
  GitPullRequest,
  Hammer,
  Layers,
  Lightbulb,
  MessageSquare,
  Minus,
  Package,
  Play,
  Plus,
  RefreshCw,
  Route,
  ScanSearch,
  Scale,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Telescope,
  Terminal,
  Trash2,
  TriangleAlert,
  User,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { RequireAuth } from "@/components/auth/RequireAuth"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/components/lib/utils"

// ────────────────────────────────────────────────────────────────────────────
// Types · constants
// ────────────────────────────────────────────────────────────────────────────

type Level = "Explorer" | "Architect" | "Veteran"
type RepoType = "single-package" | "monorepo"
type Tone = "sky" | "violet" | "amber" | "lime" | "rose"
type StepId = "fork" | "setup" | "run" | "issue" | "explore" | "change" | "verify" | "pr" | "review"
type AreaKind = "core" | "interface" | "data" | "tests" | "docs" | "tooling" | "examples"

interface RepoMeta {
  stars?: number
  forks?: number
  openIssues?: number
  license?: string | null
  topics?: string[]
  lastPushed?: string | null
  primaryLanguage?: string | null
  framework?: string | null
  repositoryType?: RepoType | null
}

/** Facts the server derives from the file tree. They never come from the model. */
interface Facts {
  files: number
  folders: number
  size: "tiny" | "small" | "medium" | "large" | "huge"
  skipped: number
  languages: { name: string; files: number; pct: number }[]
  topFolders: { name: string; files: number }[]
  packages: { path: string; files: number }[]
  manager: string | null
  docs: {
    readme: string | null
    contributing: string | null
    conduct: string | null
    security: string | null
    license: string | null
    changelog: string | null
    architecture: string | null
    development: string | null
    prTemplate: string | null
    issueTemplates: number
  }
  ci: { provider: string | null; workflows: number }
  tests: { files: number; folders: string[]; tools: string[] }
  tooling: string[]
  envExample: string | null
  entry: string[]
}

interface TechItem {
  name: string
  role: string
  note: string
  files: string[]
}

interface Area {
  path: string
  title: string
  kind: AreaKind
  summary: string
  files: number
  keyFiles: { path: string; why: string }[]
  tips: string[]
}

interface Step {
  id: StepId
  summary: string
  actions: string[]
  commands: string[]
  files: string[]
  watchOut: string
  done: string
  /** True when the step is the built-in default rather than the model's own. */
  generic: boolean
}

/** What /api/gitlense returns under `result`. Every field is normalised by parseResult before it reaches the UI. */
interface AnalysisResult {
  purpose: string
  architecture: string | null
  tech: TechItem[]
  areas: Area[]
  startFiles: { path: string; why: string }[]
  roadmap: Step[]
  roadmapSource: "ai" | "mixed" | "default"
}

interface Analysis {
  id: number
  owner: string
  repo: string
  url: string
  level: Level
  /** Structured breakdown, or null when the model's JSON could not be parsed (then `raw` is shown). */
  result: AnalysisResult | null
  raw: string
  meta: RepoMeta
  facts: Facts | null
  /** Set when the link was an issue or a pull request: what it says, and the brief about it. A repository link leaves it empty. */
  issue?: IssueState | null
}

/** What GitHub says about an issue or pull request. The server reads it from GitHub, so none of it comes from the model. */
interface IssueFacts {
  kind: "issue" | "pull"
  number: number
  title: string
  state: "open" | "closed" | "merged"
  draft: boolean
  locked: boolean
  author: string | null
  labels: { name: string; color: string }[]
  assignees: string[]
  comments: number
  createdAt: string | null
  updatedAt: string | null
  closedAt: string | null
  /** Pull requests in the same repository that mention the item. */
  prs: { number: number; title: string; state: "open" | "merged" | "closed" }[]
  /** Pull requests only: how big the change is. */
  changes: { files: number; additions: number; deletions: number } | null
}

/** The model's brief about the item: what it asks, where to look, how to approach it. Every field is normalised by parseBrief. */
interface IssueBrief {
  kind: "bug" | "feature" | "docs" | "refactor" | "question" | "other"
  summary: string
  problem: string
  expected: string
  difficulty: "easy" | "medium" | "hard" | null
  difficultyWhy: string
  where: { path: string; why: string }[]
  plan: string[]
  watchOut: string
  doneWhen: string
  askFirst: string
}

interface IssueState {
  facts: IssueFacts
  /** The brief, or null when the model's JSON could not be parsed (then `raw` is shown). */
  brief: IssueBrief | null
  raw: string
}

/** The structured chat answer: a direct answer first, then only the parts that help act on it. */
interface Answer {
  tldr: string
  steps: string[]
  points: string[]
  files: { path: string; why: string }[]
  commands: string[]
  watchOut: string
  followUps: string[]
}

interface ChatMessage {
  id: number
  role: "user" | "assistant"
  content: string
  answer?: Answer | null
  /** True for the answer that has just arrived, so it types itself out once. */
  fresh?: boolean
  /** An error row shown in the thread. It is never sent back to the server as history. */
  failed?: boolean
}

interface FileDive {
  path: string
  lines: number
  truncated: boolean
  summary: string
  parts: { name: string; what: string }[]
  change: string[]
  watchOut: string
  tryIt: string
}

type Detail =
  | { kind: "area"; area: Area }
  | { kind: "tech"; tech: TechItem }
  | { kind: "file"; path: string; why: string; back: Detail | null }

const BRAND = "#39d353"
const CHAT_LIMIT = 2000
const HISTORY_LIMIT = 12

const LEVELS: { id: Level; tone: Tone; icon: LucideIcon; tagline: string; quote: string; blurb: string }[] = [
  { id: "Explorer", tone: "sky", icon: Compass, tagline: "New to this stack", quote: "Walk me through it.", blurb: "Plain English, every term explained, every command spelled out." },
  { id: "Architect", tone: "violet", icon: Blocks, tagline: "Comfortable with code", quote: "Show me how it is wired.", blurb: "How the repo is organized and what to know before changing it." },
  { id: "Veteran", tone: "amber", icon: Telescope, tagline: "Done this before", quote: "Skip the tour.", blurb: "Trade-offs, risks and the parts a quick skim would miss." },
]

/** Full class strings per tone, so Tailwind can see every one of them. Lime is the brand colour. */
const TONES: Record<Tone, { icon: string; chip: string; text: string; dot: string; bar: string; border: string; soft: string; ring: string }> = {
  sky: { icon: "border-sky-400/25 bg-sky-400/10 text-sky-300", chip: "border-sky-400/25 bg-sky-400/10 text-sky-200", text: "text-sky-300", dot: "bg-sky-400", bar: "bg-sky-400", border: "border-sky-400/40", soft: "bg-sky-400/[0.07]", ring: "ring-sky-400/50" },
  violet: { icon: "border-violet-400/25 bg-violet-400/10 text-violet-300", chip: "border-violet-400/25 bg-violet-400/10 text-violet-200", text: "text-violet-300", dot: "bg-violet-400", bar: "bg-violet-400", border: "border-violet-400/40", soft: "bg-violet-400/[0.07]", ring: "ring-violet-400/50" },
  amber: { icon: "border-amber-400/25 bg-amber-400/10 text-amber-300", chip: "border-amber-400/25 bg-amber-400/10 text-amber-200", text: "text-amber-300", dot: "bg-amber-400", bar: "bg-amber-400", border: "border-amber-400/40", soft: "bg-amber-400/[0.07]", ring: "ring-amber-400/50" },
  rose: { icon: "border-rose-400/25 bg-rose-400/10 text-rose-300", chip: "border-rose-400/25 bg-rose-400/10 text-rose-200", text: "text-rose-300", dot: "bg-rose-400", bar: "bg-rose-400", border: "border-rose-400/40", soft: "bg-rose-400/[0.07]", ring: "ring-rose-400/50" },
  lime: { icon: "border-[#39d353]/25 bg-[#39d353]/10 text-[#7ee787]", chip: "border-[#39d353]/25 bg-[#39d353]/10 text-[#aff5b4]", text: "text-[#7ee787]", dot: "bg-[#39d353]", bar: "bg-[#39d353]", border: "border-[#39d353]/40", soft: "bg-[#39d353]/[0.06]", ring: "ring-[#39d353]/50" },
}

/** Four phases from nothing to a merged pull request. Each step belongs to one, and each phase has its own colour. */
const PHASES: { label: string; tone: Tone }[] = [
  { label: "Setup", tone: "sky" },
  { label: "Find", tone: "violet" },
  { label: "Build", tone: "amber" },
  { label: "Ship", tone: "lime" },
]

const STEP_META: Record<StepId, { title: string; icon: LucideIcon; phase: number }> = {
  fork: { title: "Fork and clone", icon: GitFork, phase: 0 },
  setup: { title: "Install and configure", icon: Wrench, phase: 0 },
  run: { title: "Run it once", icon: Play, phase: 0 },
  issue: { title: "Pick an issue", icon: CircleDot, phase: 1 },
  explore: { title: "Find the code", icon: ScanSearch, phase: 1 },
  change: { title: "Make the change", icon: Hammer, phase: 2 },
  verify: { title: "Test and lint", icon: FlaskConical, phase: 2 },
  pr: { title: "Open the pull request", icon: GitPullRequest, phase: 3 },
  review: { title: "Review and merge", icon: GitMerge, phase: 3 },
}
const STEP_ORDER = Object.keys(STEP_META) as StepId[]

const AREA_META: Record<AreaKind, { label: string; icon: LucideIcon; tone: Tone }> = {
  core: { label: "Core", icon: Cpu, tone: "sky" },
  interface: { label: "Interface", icon: Layers, tone: "violet" },
  data: { label: "Data", icon: Database, tone: "amber" },
  tests: { label: "Tests", icon: FlaskConical, tone: "lime" },
  docs: { label: "Docs", icon: BookOpen, tone: "sky" },
  tooling: { label: "Tooling", icon: Wrench, tone: "amber" },
  examples: { label: "Examples", icon: Sparkles, tone: "violet" },
}

interface PopularRepo {
  repo: string
  desc: string
  lang: string
  tag: string
}

/** Six of these are shown at a time, and a refresh avoids the six shown last time. */
const POPULAR_POOL: PopularRepo[] = [
  { repo: "vercel/next.js", desc: "The React framework for production", lang: "TypeScript", tag: "Frontend" },
  { repo: "facebook/react", desc: "The library for web and native user interfaces", lang: "JavaScript", tag: "Frontend" },
  { repo: "vuejs/core", desc: "The progressive JavaScript framework", lang: "TypeScript", tag: "Frontend" },
  { repo: "vitejs/vite", desc: "Next generation frontend tooling", lang: "TypeScript", tag: "DevTools" },
  { repo: "shadcn-ui/ui", desc: "Beautifully designed components you can copy into your app", lang: "TypeScript", tag: "UI kit" },
  { repo: "withastro/astro", desc: "The web framework for content-driven websites", lang: "TypeScript", tag: "Frontend" },
  { repo: "excalidraw/excalidraw", desc: "Virtual whiteboard for sketching hand-drawn diagrams", lang: "TypeScript", tag: "App" },
  { repo: "microsoft/vscode", desc: "Visual Studio Code, the open source editor", lang: "TypeScript", tag: "Editor" },
  { repo: "expressjs/express", desc: "Fast, minimalist web framework for Node.js", lang: "JavaScript", tag: "Backend" },
  { repo: "nestjs/nest", desc: "A progressive Node.js framework for scalable server-side apps", lang: "TypeScript", tag: "Backend" },
  { repo: "honojs/hono", desc: "A small, fast web framework built on Web Standards", lang: "TypeScript", tag: "Backend" },
  { repo: "trpc/trpc", desc: "End-to-end typesafe APIs made easy", lang: "TypeScript", tag: "Backend" },
  { repo: "prisma/prisma", desc: "Next-generation ORM for Node.js and TypeScript", lang: "TypeScript", tag: "Database" },
  { repo: "drizzle-team/drizzle-orm", desc: "A headless TypeScript ORM with a SQL-like API", lang: "TypeScript", tag: "Database" },
  { repo: "redis/redis", desc: "The in-memory data structure store", lang: "C", tag: "Database" },
  { repo: "fastapi/fastapi", desc: "A high performance Python web framework, easy to learn", lang: "Python", tag: "Backend" },
  { repo: "django/django", desc: "The web framework for perfectionists with deadlines", lang: "Python", tag: "Backend" },
  { repo: "pallets/flask", desc: "The Python micro framework for web applications", lang: "Python", tag: "Backend" },
  { repo: "psf/requests", desc: "A simple, yet elegant, HTTP library for Python", lang: "Python", tag: "Library" },
  { repo: "home-assistant/core", desc: "Open source home automation that puts local control first", lang: "Python", tag: "Automation" },
  { repo: "pytorch/pytorch", desc: "Tensors and dynamic neural networks in Python", lang: "Python", tag: "AI" },
  { repo: "huggingface/transformers", desc: "State-of-the-art machine learning models for PyTorch and JAX", lang: "Python", tag: "AI" },
  { repo: "langchain-ai/langchain", desc: "Build context-aware reasoning applications", lang: "Python", tag: "AI" },
  { repo: "denoland/deno", desc: "A modern runtime for JavaScript and TypeScript", lang: "Rust", tag: "Runtime" },
  { repo: "oven-sh/bun", desc: "A fast JavaScript runtime, bundler, test runner and package manager", lang: "Zig", tag: "Runtime" },
  { repo: "tauri-apps/tauri", desc: "Build smaller, faster desktop apps with a web frontend", lang: "Rust", tag: "Desktop" },
  { repo: "rust-lang/rust-analyzer", desc: "A Rust compiler front-end for IDEs", lang: "Rust", tag: "DevTools" },
  { repo: "BurntSushi/ripgrep", desc: "Recursively searches directories for a regex pattern", lang: "Rust", tag: "CLI" },
  { repo: "sharkdp/bat", desc: "A cat clone with syntax highlighting and Git integration", lang: "Rust", tag: "CLI" },
  { repo: "junegunn/fzf", desc: "A command-line fuzzy finder", lang: "Go", tag: "CLI" },
  { repo: "cli/cli", desc: "GitHub's official command line tool", lang: "Go", tag: "CLI" },
  { repo: "gin-gonic/gin", desc: "A fast, full-featured web framework for Go", lang: "Go", tag: "Backend" },
  { repo: "flutter/flutter", desc: "Build beautiful apps for any screen from one codebase", lang: "Dart", tag: "Mobile" },
  { repo: "rails/rails", desc: "Ruby on Rails, the full-stack web framework", lang: "Ruby", tag: "Backend" },
  { repo: "spring-projects/spring-boot", desc: "Spring Boot helps you build production-grade applications", lang: "Java", tag: "Backend" },
]

const HOW_IT_WORKS: { title: string; desc: string; tone: Tone }[] = [
  { title: "Paste a link", desc: "A GitHub repo, issue or PR. Paste the URL or pick one above.", tone: "sky" },
  { title: "GitLense reads it", desc: "The file tree, manifests, docs and the files most worth opening. Real files, not a summary of the README.", tone: "violet" },
  { title: "Get your roadmap", desc: "Nine steps from fork to merged pull request, written for your level, with the exact commands and files.", tone: "amber" },
  { title: "Ask anything", desc: "The chat already knows the repo. One question gets one complete answer.", tone: "lime" },
]

const ASK_PLACEHOLDERS = [
  "Ask about this repo",
  "How do I make my first contribution?",
  "Which files should I read first?",
  "How do I run the tests?",
  "What does CI check on a pull request?",
  "Where would I fix a small bug?",
]

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

function cssVars(vars: Record<string, string | number>) {
  return vars as CSSProperties
}

const OWNER = "[A-Za-z0-9][A-Za-z0-9-]{0,38}"
const REPO = "[A-Za-z0-9._-]{1,100}"
const REPO_URL_RE = new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/(${OWNER})/(${REPO})(?:[/?#].*)?$`, "i")
const REPO_SSH_RE = new RegExp(`^git@github\\.com:(${OWNER})/(${REPO})$`, "i")
const REPO_SHORT_RE = new RegExp(`^(${OWNER})/(${REPO})$`)

const ITEM_RE = new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/${OWNER}/${REPO}/(issues|pull)/(\\d{1,9})(?:[/?#].*)?$`, "i")

/** An issue or a pull request link, with the number: what GitLense needs to tell it from a repository link. */
interface LinkItem {
  kind: "issue" | "pull"
  number: number
  url: string
}

/** Accepts a full URL, "github.com/owner/repo", an SSH remote or plain "owner/repo". An issue or pull request link also says which one it is. */
function parseRepoInput(raw: string): { owner: string; repo: string; url: string; item: LinkItem | null } | null {
  const value = raw.trim()
  const m = value.match(REPO_URL_RE) ?? value.match(REPO_SSH_RE) ?? value.match(REPO_SHORT_RE)
  if (!m) return null
  const owner = m[1]
  const repo = m[2].replace(/\.git$/i, "")
  if (!repo || repo === "." || repo === "..") return null
  const url = `https://github.com/${owner}/${repo}`
  const hit = value.match(ITEM_RE)
  const kind = hit && hit[1].toLowerCase() === "pull" ? "pull" : "issue"
  const number = hit ? Number(hit[2]) : 0
  return { owner, repo, url, item: hit && number > 0 ? { kind, number, url: `${url}/${kind === "pull" ? "pull" : "issues"}/${number}` } : null }
}

/** `/gitlense?url=` is how Hunt hands over an issue link. Only a GitHub repository, issue or pull request link is taken. */
function parseHuntLink(raw: string): { value: string; label: string } | null {
  const m = raw.trim().match(new RegExp(`^https://github\\.com/(${OWNER})/(${REPO})(?:/(issues|pull)/(\\d+))?(?:[/?#].*)?$`, "i"))
  if (!m) return null
  const repo = m[2].replace(/\.git$/i, "")
  if (!repo || repo === "." || repo === "..") return null
  const tail = m[3] ? `/${m[3].toLowerCase()}/${m[4]}` : ""
  return { value: `https://github.com/${m[1]}/${repo}${tail}`, label: `${m[1]}/${repo}${m[4] ? `#${m[4]}` : ""}` }
}

const noopSubscribe = () => () => {}

function avatarUrl(login: string, px = 80) {
  return `https://github.com/${encodeURIComponent(login)}.png?size=${px}`
}

const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/")
const blobUrl = (repoUrl: string, path: string) => `${repoUrl}/blob/HEAD/${encodePath(path)}`
const treeUrl = (repoUrl: string, path: string) => `${repoUrl}/tree/HEAD/${encodePath(path)}`

const COMPACT_FORMAT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
/** 1 234 becomes "1.2K". Small numbers stay exact. */
function compact(n: number) {
  return n < 1000 ? String(n) : COMPACT_FORMAT.format(n)
}
const grouped = (n: number) => n.toLocaleString("en")
/** "1 file", "2 files": a count with its noun in the right number. */
const plural = (n: number, one: string, many = `${one}s`) => `${grouped(n)} ${n === 1 ? one : many}`

const RELATIVE_TIME = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
const TIME_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
]
function timeAgo(iso: string | null | undefined) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const diff = Math.round((t - Date.now()) / 1000)
  for (const [unit, secs] of TIME_UNITS) {
    if (Math.abs(diff) >= secs) return RELATIVE_TIME.format(Math.round(diff / secs), unit)
  }
  return "just now"
}

function formatExactDate(iso: string | null | undefined) {
  if (!iso) return undefined
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? undefined : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })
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
  Zig: "#ec915c", Clojure: "#db5855", OCaml: "#ef7a08", Astro: "#ff5a03", Julia: "#a270ba",
}
const FALLBACK_LANG_COLORS = ["#8b95a5", "#6b7280", "#9ca3af", "#7c8798", "#a1a1aa"]
function langColor(name: string) {
  const known = LANG_COLORS[name]
  if (known) return known
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return FALLBACK_LANG_COLORS[h % FALLBACK_LANG_COLORS.length]
}

function splitPath(path: string) {
  const i = path.lastIndexOf("/")
  return i === -1 ? { dir: "", file: path } : { dir: path.slice(0, i + 1), file: path.slice(i + 1) }
}

/** A path that wraps after a slash, so a narrow screen never splits a folder name in the middle. */
function Breakable({ text }: { text: string }) {
  const parts = text.split("/")
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && (
            <>
              /<wbr />
            </>
          )}
        </Fragment>
      ))}
    </>
  )
}

/** The model is told to avoid markdown in these fields; this removes the odd **bold** that slips through. */
function cleanText(s: string) {
  return s.replace(/\*\*([^*\n]+)\*\*/g, "$1").trim()
}

/** Renders `backtick` spans as inline code without a markdown parser, so the structured cards can never grow tables or HTML. */
function withInlineCode(text: string) {
  return text.split(/(`[^`\n]+`)/g).map((part) =>
    part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
      <code key={part} className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.88em] text-neutral-100">
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={part}>{part}</span>
    )
  )
}

function nodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join("")
  if (node && typeof node === "object" && "props" in node) {
    return nodeText((node as { props: { children?: ReactNode } }).props.children)
  }
  return ""
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Insecure origins (a LAN IP in dev) have no async clipboard; fall back to a hidden textarea.
    try {
      const ta = document.createElement("textarea")
      ta.value = text
      ta.setAttribute("readonly", "")
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none"
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand("copy")
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** Feeds the cursor position to `.gl-spot` cards (CSS does the drawing, so nothing re-renders). */
function trackPointer(e: ReactPointerEvent<HTMLElement>) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty("--mx", `${e.clientX - r.left}px`)
  el.style.setProperty("--my", `${e.clientY - r.top}px`)
}

/** True while an element's content is taller than the element, so a scroll area gets a keyboard stop only when it actually scrolls. */
function useOverflowY(ref: RefObject<HTMLElement | null>) {
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const measure = () => setScrolls(node.scrollHeight > node.clientHeight + 1)
    const resize = new ResizeObserver(measure)
    const mutate = new MutationObserver(measure)
    resize.observe(node)
    mutate.observe(node, { childList: true, subtree: true, characterData: true })
    return () => {
      resize.disconnect()
      mutate.disconnect()
    }
  }, [ref])
  return scrolls
}

function useMedia(query: string) {
  const subscribe = useMemo(
    () => (notify: () => void) => {
      const m = window.matchMedia(query)
      m.addEventListener("change", notify)
      return () => m.removeEventListener("change", notify)
    },
    [query]
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

/** Fades a section in the first time it scrolls into view. With reduced motion, or without IntersectionObserver, it simply shows. */
function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined" || prefersReducedMotion()) {
      const id = requestAnimationFrame(() => setShown(true))
      return () => cancelAnimationFrame(id)
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.05 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={cn("gl-reveal", shown && "is-in", className)} style={cssVars({ "--d": `${delay}ms` })}>
      {children}
    </div>
  )
}

/** Counts up to `target` once it is known. Reduced motion jumps straight there. */
function useCountUp(target: number, run = true) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!run) return
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => setValue(target))
      return () => cancelAnimationFrame(id)
    }
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 800)
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, run])
  return value
}

// ── Small browser stores ─────────────────────────────────────────────────────
// localStorage is a convenience here (a remembered checklist, the last repos shown). It can be missing or
// throw, so every access is wrapped and the page works without it.

function readJsonList(key: string): string[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(key) || "[]")
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []
  } catch {
    return []
  }
}
function writeJsonList(key: string, list: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // private mode or a full quota: nothing to do
  }
}

const POPULAR_KEY = "gl:popular"
let popularPicks: PopularRepo[] | null = null
const popularListeners = new Set<() => void>()

/** Six repos with a mix of languages, never the ones in `exclude` (the last six shown). */
function pickPopular(exclude: string[]): PopularRepo[] {
  const excluded = new Set(exclude)
  const rest = POPULAR_POOL.filter((r) => !excluded.has(r.repo))
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  const picked: PopularRepo[] = []
  const pickedRepos = new Set<PopularRepo>()
  for (const r of rest) {
    if (picked.filter((p) => p.lang === r.lang).length < 2) {
      picked.push(r)
      pickedRepos.add(r)
    }
    if (picked.length === 6) break
  }
  for (const r of rest) {
    if (picked.length < 6 && !pickedRepos.has(r)) {
      picked.push(r)
      pickedRepos.add(r)
    }
  }
  return picked
}

function getPopular() {
  if (!popularPicks) {
    popularPicks = pickPopular(readJsonList(POPULAR_KEY))
    writeJsonList(POPULAR_KEY, popularPicks.map((r) => r.repo))
  }
  return popularPicks
}

function shufflePopular() {
  popularPicks = pickPopular(getPopular().map((r) => r.repo))
  writeJsonList(POPULAR_KEY, popularPicks.map((r) => r.repo))
  popularListeners.forEach((l) => l())
}

/** Null on the server and during hydration, then a fresh pick on every page load. */
function usePopular() {
  return useSyncExternalStore(
    (notify) => {
      popularListeners.add(notify)
      return () => {
        popularListeners.delete(notify)
      }
    },
    getPopular,
    () => null
  )
}

/** Steps a reader has ticked off, remembered per repository. */
function useChecklist(key: string) {
  const storeKey = `gl:done:${key}`
  const [done, setDone] = useState<string[]>(() => readJsonList(storeKey))
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]
    setDone(next)
    writeJsonList(storeKey, next)
  }
  return [done, toggle] as const
}

// ── Response parsing ─────────────────────────────────────────────────────────
// The API is trusted to be well-shaped, but the page never assumes it: anything
// that is not the expected type is dropped instead of crashing a render.

const str = (v: unknown) => (typeof v === "string" ? cleanText(v) : "")
const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback)
const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const strList = (v: unknown, max = 12) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map(cleanText).slice(0, max) : []

function parseFacts(raw: unknown): Facts | null {
  const f = rec(raw)
  if (!f) return null
  const docs = rec(f.docs) ?? {}
  const ci = rec(f.ci) ?? {}
  const tests = rec(f.tests) ?? {}
  const path = (v: unknown) => (typeof v === "string" && v ? v : null)
  const pairs = (v: unknown, a: string, b: string, max: number) =>
    (Array.isArray(v) ? v : []).flatMap((x) => {
      const o = rec(x)
      return o && typeof o[a] === "string" ? [{ [a]: o[a] as string, [b]: num(o[b]) }] : []
    }).slice(0, max)
  const size = f.size
  return {
    files: num(f.files),
    folders: num(f.folders),
    size: size === "tiny" || size === "small" || size === "medium" || size === "large" || size === "huge" ? size : "small",
    skipped: num(f.skipped),
    languages: (Array.isArray(f.languages) ? f.languages : []).flatMap((x) => {
      const o = rec(x)
      return o && typeof o.name === "string" ? [{ name: o.name, files: num(o.files), pct: num(o.pct) }] : []
    }).slice(0, 5),
    topFolders: pairs(f.topFolders, "name", "files", 8) as Facts["topFolders"],
    packages: pairs(f.packages, "path", "files", 12) as Facts["packages"],
    manager: path(f.manager),
    docs: {
      readme: path(docs.readme), contributing: path(docs.contributing), conduct: path(docs.conduct), security: path(docs.security),
      license: path(docs.license), changelog: path(docs.changelog), architecture: path(docs.architecture),
      development: path(docs.development), prTemplate: path(docs.prTemplate), issueTemplates: num(docs.issueTemplates),
    },
    ci: { provider: path(ci.provider), workflows: num(ci.workflows) },
    tests: { files: num(tests.files), folders: strList(tests.folders, 3), tools: strList(tests.tools, 6) },
    tooling: strList(f.tooling, 16),
    envExample: path(f.envExample),
    entry: strList(f.entry, 5),
  }
}

function parseResult(raw: unknown): AnalysisResult | null {
  const r = rec(raw)
  const purpose = r ? str(r.purpose) : ""
  if (!r || !purpose) return null

  const tech = (Array.isArray(r.tech) ? r.tech : []).flatMap((x): TechItem[] => {
    const o = rec(x)
    const name = o ? str(o.name) : ""
    return o && name ? [{ name, role: str(o.role), note: str(o.note), files: strList(o.files, 2) }] : []
  })

  const keyFiles = (v: unknown) =>
    (Array.isArray(v) ? v : []).flatMap((x) => {
      const o = rec(x)
      return o && typeof o.path === "string" && o.path ? [{ path: o.path, why: str(o.why) }] : []
    })

  const areas = (Array.isArray(r.areas) ? r.areas : []).flatMap((x): Area[] => {
    const o = rec(x)
    const path = o && typeof o.path === "string" ? o.path : ""
    const summary = o ? str(o.summary) : ""
    if (!o || !path || !summary) return []
    const kind = o.kind as AreaKind
    return [{ path, title: str(o.title) || path, kind: kind in AREA_META ? kind : "core", summary, files: num(o.files), keyFiles: keyFiles(o.keyFiles), tips: strList(o.tips, 3) }]
  })

  const roadmap = (Array.isArray(r.roadmap) ? r.roadmap : []).flatMap((x): Step[] => {
    const o = rec(x)
    const id = o?.id as StepId
    if (!o || !(id in STEP_META)) return []
    return [{ id, summary: str(o.summary), actions: strList(o.actions, 5), commands: strList(o.commands, 5), files: strList(o.files, 4), watchOut: str(o.watchOut), done: str(o.done), generic: o.generic === true }]
  })
  roadmap.sort((a, b) => STEP_ORDER.indexOf(a.id) - STEP_ORDER.indexOf(b.id))

  return {
    purpose,
    architecture: str(r.architecture) || null,
    tech,
    areas,
    startFiles: keyFiles(r.startFiles),
    roadmap,
    roadmapSource: r.roadmapSource === "ai" || r.roadmapSource === "mixed" ? r.roadmapSource : "default",
  }
}

/** Reads the deterministic facts (GitHub numbers, detected framework) from a result or from the raw-text fallback. */
function parseMeta(src: unknown): RepoMeta {
  const s = rec(src)
  if (!s) return {}
  const m = rec(s.metadata) ?? {}
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null)
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined)
  const license = text(m.license)
  return {
    stars: count(m.stars),
    forks: count(m.forks),
    openIssues: count(m.openIssues),
    license: license === "NOASSERTION" ? "Other license" : license,
    lastPushed: text(m.lastPushed),
    primaryLanguage: text(m.primaryLanguage),
    topics: Array.isArray(m.topics) ? m.topics.filter((t): t is string => typeof t === "string" && t.length > 0) : [],
    framework: text(s.framework),
    repositoryType: s.repositoryType === "monorepo" || s.repositoryType === "single-package" ? s.repositoryType : null,
  }
}

/** Builds an Analysis from a `result` or `raw` stream event. Returns null when it holds nothing usable. */
function toAnalysis(
  event: Record<string, unknown>,
  fallback: { owner: string; repo: string },
  level: Level,
  id: number,
  streamed: { facts: Facts | null; meta: RepoMeta }
): Analysis | null {
  const owner = typeof event.owner === "string" && event.owner ? event.owner : fallback.owner
  const repo = typeof event.repo === "string" && event.repo ? event.repo : fallback.repo
  const base = { id, owner, repo, url: `https://github.com/${owner}/${repo}`, level }
  const result = parseResult(event.result)
  const r = rec(event.result)
  const facts = parseFacts(r?.facts ?? event.facts) ?? streamed.facts
  if (result) return { ...base, result, raw: "", meta: { ...streamed.meta, ...parseMeta(event.result) }, facts }
  const raw = typeof event.raw === "string" ? event.raw : ""
  return raw.trim() ? { ...base, result: null, raw, meta: { ...streamed.meta, ...parseMeta(event) }, facts } : null
}

const ISSUE_STATES = ["open", "closed", "merged"] as const
const BRIEF_KINDS = ["bug", "feature", "docs", "refactor", "question", "other"] as const
const BRIEF_DIFFICULTIES = ["easy", "medium", "hard"] as const

/** Text that GitHub supplied: kept as written, only tidied. */
const plain = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")
const whole = (v: unknown) => Math.max(0, Math.floor(num(v)))

/** Reads the `issue` stream event. It comes from GitHub through the server, so the page checks the shape and nothing more. */
function parseIssueFacts(raw: unknown): IssueFacts | null {
  const f = rec(raw)
  if (!f) return null
  const number = whole(f.number)
  const title = plain(f.title)
  if (number < 1 || !title) return null
  const date = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null)
  const changes = rec(f.changes)
  return {
    kind: f.kind === "pull" ? "pull" : "issue",
    number,
    title,
    state: ISSUE_STATES.find((s) => s === f.state) ?? "open",
    draft: f.draft === true,
    locked: f.locked === true,
    author: plain(f.author, 40) || null,
    labels: (Array.isArray(f.labels) ? f.labels : [])
      .flatMap((l) => {
        const o = rec(l)
        const name = o ? plain(o.name, 50) : ""
        return o && name ? [{ name, color: typeof o.color === "string" && /^[0-9a-f]{6}$/i.test(o.color) ? o.color : "" }] : []
      })
      .slice(0, 8),
    assignees: (Array.isArray(f.assignees) ? f.assignees : [])
      .map((x) => plain(x, 40))
      .filter(Boolean)
      .slice(0, 5),
    comments: whole(f.comments),
    createdAt: date(f.createdAt),
    updatedAt: date(f.updatedAt),
    closedAt: date(f.closedAt),
    prs: (Array.isArray(f.prs) ? f.prs : [])
      .flatMap((p) => {
        const o = rec(p)
        const n = o ? whole(o.number) : 0
        return o && n > 0 ? [{ number: n, title: plain(o.title, 140), state: o.state === "merged" ? ("merged" as const) : o.state === "closed" ? ("closed" as const) : ("open" as const) }] : []
      })
      .slice(0, 5),
    changes: changes ? { files: whole(changes.files), additions: whole(changes.additions), deletions: whole(changes.deletions) } : null,
  }
}

/** Reads the `brief` stream event. Text is tidied, an unknown kind falls back to "other", and a brief with no summary is no brief. */
function parseBrief(raw: unknown): IssueBrief | null {
  const r = rec(raw)
  const summary = r ? str(r.summary) : ""
  if (!r || !summary) return null
  const difficulty = BRIEF_DIFFICULTIES.find((d) => d === r.difficulty) ?? null
  return {
    kind: BRIEF_KINDS.find((k) => k === r.kind) ?? "other",
    summary,
    problem: str(r.problem),
    expected: str(r.expected),
    difficulty,
    difficultyWhy: difficulty ? str(r.difficultyWhy) : "",
    where: (Array.isArray(r.where) ? r.where : [])
      .flatMap((w) => {
        const o = rec(w)
        const path = o && typeof o.path === "string" ? o.path.trim() : ""
        return o && path ? [{ path, why: str(o.why) }] : []
      })
      .slice(0, 4),
    plan: strList(r.plan, 6),
    watchOut: str(r.watchOut),
    doneWhen: str(r.doneWhen),
    askFirst: str(r.askFirst),
  }
}

/** Builds the Analysis for an issue or pull request from the `brief` (or `raw`) stream event. Returns null when it holds nothing usable. */
function toIssueAnalysis(
  event: Record<string, unknown>,
  fallback: { owner: string; repo: string },
  level: Level,
  id: number,
  streamed: { facts: Facts | null; meta: RepoMeta; issue: IssueFacts | null }
): Analysis | null {
  if (!streamed.issue) return null
  const brief = event.t === "brief" ? parseBrief(event.brief) : null
  const raw = event.t === "raw" && typeof event.raw === "string" ? event.raw.trim() : ""
  if (!brief && !raw) return null
  return {
    id,
    owner: fallback.owner,
    repo: fallback.repo,
    url: `https://github.com/${fallback.owner}/${fallback.repo}`,
    level,
    result: null,
    raw: "",
    meta: streamed.meta,
    facts: streamed.facts,
    issue: { facts: streamed.issue, brief, raw: brief ? "" : raw },
  }
}

/** The canonical link to the issue or pull request an analysis carries. */
function issueUrl(a: Analysis): string {
  const f = a.issue?.facts
  return f ? `${a.url}/${f.kind === "pull" ? "pull" : "issues"}/${f.number}` : a.url
}

/** What the chat is told about the issue or pull request. It goes first: it is what the person came to ask about. */
function serializeIssueForChat(a: Analysis): string {
  const s = a.issue
  if (!s) return ""
  const f = s.facts
  const b = s.brief
  const detail = [f.state === "open" && f.draft ? "draft" : f.state, f.labels.length ? `labels: ${f.labels.map((l) => l.name).join(", ")}` : "", f.assignees.length ? `assigned to ${f.assignees.join(", ")}` : ""]
    .filter(Boolean)
    .join("; ")
  return [
    `${f.kind === "pull" ? "Pull request" : "Issue"} the person is asking about: ${a.owner}/${a.repo}#${f.number}, "${f.title}" (${detail}).`,
    f.prs.length ? `Pull requests that mention it: ${f.prs.map((p) => `#${p.number} (${p.state})`).join(", ")}.` : "",
    f.changes ? `Size of the change: ${plural(f.changes.files, "file")}, +${f.changes.additions} -${f.changes.deletions}.` : "",
    b
      ? [
          `Summary: ${b.summary}`,
          b.problem ? `Problem: ${b.problem}` : "",
          b.expected ? `Expected: ${b.expected}` : "",
          b.difficulty ? `Difficulty: ${b.difficulty}${b.difficultyWhy ? `. ${b.difficultyWhy}` : ""}` : "",
          b.where.length ? `Where to look:\n${b.where.map((w) => `- ${w.path}: ${w.why}`).join("\n")}` : "",
          b.plan.length ? `How to approach it:\n${b.plan.map((p, i) => `${i + 1}. ${p}`).join("\n")}` : "",
          b.watchOut ? `Watch out: ${b.watchOut}` : "",
          b.doneWhen ? `Done when: ${b.doneWhen}` : "",
          b.askFirst ? `Worth asking the maintainers first: ${b.askFirst}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : s.raw.slice(0, 3_000),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4_000)
}

/** Before the whole repository is read, the chat still gets its basics, so "how do I run this?" has something to stand on. */
function serializeRepoFactsForChat(a: Analysis): string {
  const f = a.facts
  const lines = [
    a.meta.primaryLanguage ? `Primary language: ${a.meta.primaryLanguage}` : "",
    f && f.languages.length ? `Languages: ${f.languages.slice(0, 5).map((l) => `${l.name} ${l.pct}%`).join(", ")}` : "",
    f && f.topFolders.length ? `Top folders: ${f.topFolders.slice(0, 12).map((x) => x.name).join(", ")}` : "",
    f?.manager ? `Package manager: ${f.manager}` : "",
  ].filter(Boolean)
  return lines.length ? `Repository facts (the whole repository has not been analyzed yet):\n${lines.join("\n")}` : ""
}

/** Flattens what was found into the grounding text the chat route receives: the issue first, then the repository. */
function serializeForChat(a: Analysis): string {
  const repo = a.result || a.raw ? serializeRepoForChat(a) : serializeRepoFactsForChat(a)
  return [serializeIssueForChat(a), repo].filter(Boolean).join("\n\n").slice(0, 12_000)
}

/** The repository half of the grounding text: the breakdown, flattened. */
function serializeRepoForChat(a: Analysis): string {
  if (a.raw) return a.raw.slice(0, 12_000)
  const r = a.result
  if (!r) return ""
  const m = a.meta
  const f = a.facts
  return [
    `Purpose: ${r.purpose}`,
    r.architecture ? `Architecture: ${r.architecture}` : "",
    r.tech.length ? `Tech stack:\n${r.tech.map((t) => `- ${t.name} (${t.role}): ${t.note}${t.files.length ? ` [${t.files.join(", ")}]` : ""}`).join("\n")}` : "",
    r.areas.length
      ? `Areas of the repo:\n${r.areas.map((x) => `- ${x.path}/ (${x.title}, ${x.files} files): ${x.summary}${x.keyFiles.length ? ` Key files: ${x.keyFiles.map((k) => k.path).join(", ")}.` : ""}${x.tips.length ? ` Tips: ${x.tips.join(" ")}` : ""}`).join("\n")}`
      : "",
    r.startFiles.length ? `Start here:\n${r.startFiles.map((x) => `- ${x.path}: ${x.why}`).join("\n")}` : "",
    r.roadmap.length
      ? `Contribution roadmap:\n${r.roadmap
          .map((s, i) => `${i + 1}. ${STEP_META[s.id].title}: ${s.summary}${s.commands.length ? ` Commands: ${s.commands.join(" ; ")}.` : ""}${s.files.length ? ` Files: ${s.files.join(", ")}.` : ""}${s.watchOut ? ` Watch out: ${s.watchOut}` : ""}`)
          .join("\n")}`
      : "",
    f
      ? `Facts: ${plural(f.files, "file")} in ${plural(f.folders, "folder")}. ${f.languages.length ? `Languages: ${f.languages.map((l) => `${l.name} ${l.pct}%`).join(", ")}. ` : ""}${f.manager ? `Package manager: ${f.manager}. ` : ""}${f.ci.provider ? `CI: ${f.ci.provider}. ` : "No CI found. "}${f.tests.files ? `${plural(f.tests.files, "test file")}. ` : "No tests found. "}${f.docs.contributing ? `Contributing guide: ${f.docs.contributing}. ` : ""}${f.docs.prTemplate ? `PR template: ${f.docs.prTemplate}.` : ""}`
      : "",
    m.primaryLanguage ? `Primary language: ${m.primaryLanguage}` : "",
    m.framework ? `Framework: ${m.framework}` : "",
    m.repositoryType ? `Layout: ${m.repositoryType}` : "",
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 12_000)
}

function parseAnswer(raw: unknown): Answer | null {
  const a = rec(raw)
  const tldr = a ? str(a.tldr) : ""
  if (!a || !tldr) return null
  return {
    tldr,
    steps: strList(a.steps, 5),
    points: strList(a.points, 4),
    files: (Array.isArray(a.files) ? a.files : []).flatMap((x) => {
      const o = rec(x)
      return o && typeof o.path === "string" && o.path ? [{ path: o.path, why: str(o.why) }] : []
    }).slice(0, 3),
    commands: strList(a.commands, 3),
    watchOut: str(a.watchOut),
    followUps: strList(a.followUps, 3),
  }
}

function parseDive(raw: unknown): FileDive | null {
  const d = rec(raw)
  const summary = d ? str(d.summary) : ""
  if (!d || !summary) return null
  return {
    path: typeof d.path === "string" ? d.path : "",
    lines: num(d.lines),
    truncated: d.truncated === true,
    summary,
    parts: (Array.isArray(d.parts) ? d.parts : []).flatMap((x) => {
      const o = rec(x)
      return o && typeof o.name === "string" && o.name ? [{ name: o.name, what: str(o.what) }] : []
    }).slice(0, 6),
    change: strList(d.change, 3),
    watchOut: str(d.watchOut),
    tryIt: str(d.tryIt),
  }
}

// ── Progress ─────────────────────────────────────────────────────────────────

interface LogLine {
  id: string
  icon: LucideIcon
  tone: Tone
  label: string
  value: string
}

const SCAN_FOLDER_LINES = { tiny: 0, small: 2, medium: 3, large: 4, huge: 5 } as const
const SCAN_PACKAGE_LINES = { tiny: 0, small: 0, medium: 2, large: 3, huge: 4 } as const

/**
 * The lines of the progress log, taken from what the server actually found. A bigger repository has more to report,
 * so it gets more lines: folders, workspace packages, skipped paths.
 */
function scanLines(f: Facts): LogLine[] {
  const lines: LogLine[] = [
    { id: "tree", icon: FolderTree, tone: "sky", label: "File tree", value: `${plural(f.files, "file")} in ${plural(f.folders, "folder")}` },
  ]
  if (f.languages.length) lines.push({ id: "lang", icon: Code2, tone: "violet", label: "Languages", value: f.languages.map((l) => `${l.name} ${l.pct}%`).join(", ") })
  if (f.manager) lines.push({ id: "build", icon: Package, tone: "amber", label: "Build", value: f.packages.length >= 2 ? `${f.manager}, ${f.packages.length} workspace packages` : f.manager })
  for (const d of f.topFolders.slice(0, SCAN_FOLDER_LINES[f.size])) lines.push({ id: `dir-${d.name}`, icon: FolderTree, tone: "sky", label: "Folder", value: `${d.name}/ with ${plural(d.files, "file")}` })
  if (f.packages.length >= 2) for (const p of f.packages.slice(0, SCAN_PACKAGE_LINES[f.size])) lines.push({ id: `pkg-${p.path}`, icon: Boxes, tone: "violet", label: "Package", value: `${p.path} with ${plural(p.files, "file")}` })
  const docs = [
    f.docs.contributing && "contributing guide",
    f.docs.conduct && "code of conduct",
    f.docs.prTemplate && "pull request template",
    f.docs.issueTemplates > 0 && `${f.docs.issueTemplates} issue templates`,
  ].filter(Boolean)
  lines.push({ id: "docs", icon: BookOpen, tone: docs.length ? "lime" : "amber", label: "Docs", value: docs.length ? docs.join(", ") : "No contributing guide found" })
  lines.push({ id: "ci", icon: Play, tone: f.ci.provider ? "lime" : "amber", label: "CI", value: f.ci.provider ? `${f.ci.provider}${f.ci.workflows ? `, ${f.ci.workflows} workflows` : ""}` : "No CI configuration found" })
  lines.push({ id: "tests", icon: FlaskConical, tone: f.tests.files ? "lime" : "amber", label: "Tests", value: f.tests.files ? `${plural(f.tests.files, "test file")}${f.tests.tools.length ? `, ${f.tests.tools.slice(0, 3).join(", ")}` : ""}` : "No tests found" })
  if (f.entry.length) lines.push({ id: "entry", icon: Route, tone: "sky", label: "Entry points", value: f.entry.slice(0, 2).join(", ") })
  if (f.skipped > 0) lines.push({ id: "skip", icon: ScanSearch, tone: "amber", label: "Skipped", value: `${plural(f.skipped, "generated or vendored file")}` })
  return lines
}

// ── Streaming ────────────────────────────────────────────────────────────────

/** Reads a newline-delimited JSON body, handing over each event as soon as its line is complete. */
async function readNdjson(res: Response, onEvent: (event: Record<string, unknown>) => void) {
  const handle = (line: string) => {
    const text = line.trim()
    if (!text) return
    try {
      const event = rec(JSON.parse(text))
      if (event) onEvent(event)
    } catch {
      // a damaged line is skipped; the final event decides success
    }
  }
  if (!res.body) {
    ;(await res.text()).split("\n").forEach(handle)
    return
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    for (let i = buffer.indexOf("\n"); i !== -1; i = buffer.indexOf("\n")) {
      handle(buffer.slice(0, i))
      buffer = buffer.slice(i + 1)
    }
  }
  handle(buffer + decoder.decode())
}

class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function readError(res: Response) {
  const data: unknown = await res.json().catch(() => null)
  const message = data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string" ? (data as { error: string }).error : ""
  return new ApiError(res.status, message)
}

function describeError(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Sign in again to continue."
    return err.message || fallback
  }
  if (err instanceof TypeError) return "Can't reach GitLense. Check your connection and try again."
  return err instanceof Error && err.message ? err.message : fallback
}

function isAbort(err: unknown) {
  return (err as { name?: string } | null)?.name === "AbortError"
}

// ────────────────────────────────────────────────────────────────────────────
// Page CSS: keyframes and the few things Tailwind utilities can't express
// ────────────────────────────────────────────────────────────────────────────

const GL_CSS = `
@import url("https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap");

/* Terminal Green: GitHub-dark greys and tones replace the neutral, sky, violet, amber and rose scales on this page, its sheets and its menus. JetBrains Mono is the only typeface. */
.gl-root, .gl-sheet, .gl-menu {
  --color-neutral-50: #f0f6fc; --color-neutral-100: #e6edf3; --color-neutral-200: #c9d1d9; --color-neutral-300: #b1bac4; --color-neutral-400: #8b949e;
  --color-neutral-500: #7d8590; --color-neutral-600: #484f58; --color-neutral-700: #30363d; --color-neutral-800: #21262d; --color-neutral-900: #161b22; --color-neutral-950: #0d1117;
  --color-sky-100: #cae8ff; --color-sky-200: #a5d6ff; --color-sky-300: #79c0ff; --color-sky-400: #79c0ff; --color-sky-500: #58a6ff;
  --color-violet-100: #eddcff; --color-violet-200: #e2c5ff; --color-violet-300: #d2a8ff; --color-violet-400: #d2a8ff; --color-violet-500: #bc8cff;
  --color-amber-100: #f8e3a1; --color-amber-200: #f2cc60; --color-amber-300: #e3b341; --color-amber-400: #d29922; --color-amber-500: #bb8009;
  --color-rose-100: #ffdcd7; --color-rose-200: #ffc1ba; --color-rose-300: #ffa198; --color-rose-400: #ff7b72; --color-rose-500: #f85149;
  font-family: "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
}
.gl-root .font-mono, .gl-sheet .font-mono, .gl-menu .font-mono { font-family: inherit; }

.gl-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.14) transparent; }
.gl-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
.gl-scroll::-webkit-scrollbar-track { background: transparent; }
.gl-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border: 2px solid transparent; border-radius: 8px; background-clip: padding-box; }
.gl-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.24); border: 2px solid transparent; background-clip: padding-box; }

/* Touch: no grey flash on tap, no double-tap delay, controls are not text to select, and fields are 16px on phones so iOS does not zoom. */
.gl-root, .gl-sheet { -webkit-tap-highlight-color: transparent; }
.gl-root :is(button, [role="button"], [role="radio"], summary, a[href]), .gl-sheet :is(button, a[href]) { touch-action: manipulation; }
.gl-root :is(button, [role="button"], [role="radio"]), .gl-sheet button { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
@media (pointer: coarse) { .gl-root :is(input, textarea, select), .gl-sheet :is(input, textarea, select) { font-size: 16px; } }

/* Tailwind 4 resets buttons to the default cursor, so everything clickable here says so itself. */
.gl-root :is(button, [role="button"], [role="radio"], summary, a[href]):not(:disabled):not([aria-disabled="true"]), .gl-sheet :is(button, a[href]):not(:disabled), .gl-menu [role="menuitemradio"] { cursor: pointer; }
.gl-root :is(button, [role="button"]):disabled, .gl-sheet button:disabled { cursor: not-allowed; }

@keyframes gl-rise { from { opacity: 0; transform: translate3d(0, 10px, 0); } to { opacity: 1; transform: none; } }
@keyframes gl-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes gl-blur { from { opacity: 0; filter: blur(10px); transform: translate3d(0, 8px, 0); } to { opacity: 1; filter: blur(0); transform: none; } }
@keyframes gl-shimmer { to { transform: translateX(100%); } }
@keyframes gl-dot { 0%, 80%, 100% { opacity: .3; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
@keyframes gl-travel { from { transform: translateX(-100%); } to { transform: translateX(743%); } }
@keyframes gl-travel-y { from { transform: translateY(-100%); } to { transform: translateY(743%); } }
@keyframes gl-pop { 0% { transform: scale(.5); opacity: 0; } 60% { transform: scale(1.18); opacity: 1; } 100% { transform: scale(1); } }
@keyframes gl-caret { 50% { opacity: 0; } }
@keyframes gl-line-in { from { opacity: 0; transform: translate3d(-6px, 0, 0); } to { opacity: 1; transform: none; } }
@keyframes gl-sheen { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(330%) skewX(-18deg); } }
@keyframes gl-ph-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes gl-ping { 0% { box-shadow: 0 0 0 0 rgba(255,255,255,.45); } 100% { box-shadow: 0 0 0 12px rgba(255,255,255,0); } }

.gl-rise { animation: gl-rise .5s cubic-bezier(.22,1,.36,1) var(--d, 0ms) backwards; }
.gl-fade { animation: gl-fade .25s ease-out backwards; }
.gl-blur { animation: gl-blur .8s cubic-bezier(.22,1,.36,1) var(--d, 0ms) backwards; }
.gl-skel { position: relative; overflow: hidden; background: rgba(255,255,255,.045); }
.gl-skel::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.055), transparent); animation: gl-shimmer 1.5s ease-in-out infinite; }
.gl-dot { animation: gl-dot 1.2s ease-in-out infinite; }
.gl-dot:nth-child(2) { animation-delay: .15s; }
.gl-dot:nth-child(3) { animation-delay: .3s; }
.gl-line { animation: gl-line-in .32s cubic-bezier(.22,1,.36,1) backwards; }
.gl-pop { animation: gl-pop .38s cubic-bezier(.34,1.56,.64,1); }
.gl-ph { animation: gl-ph-in .5s cubic-bezier(.22,1,.36,1) backwards; }
.gl-ping { animation: gl-ping .9s ease-out; }
.gl-caret::after { content: ""; display: inline-block; width: 2px; height: 1.05em; margin-left: 2px; vertical-align: -.16em; background: currentColor; animation: gl-caret 1s steps(1) infinite; }

/* Hero: a faded grid behind the headline. */
.gl-grid { position: absolute; inset: 0 0 auto 0; z-index: -1; height: 620px; pointer-events: none; background-image: linear-gradient(to right, rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.05) 1px, transparent 1px); background-size: 56px 56px; -webkit-mask-image: radial-gradient(ellipse 70% 62% at 50% 0%, #000 28%, transparent 76%); mask-image: radial-gradient(ellipse 70% 62% at 50% 0%, #000 28%, transparent 76%); }
.gl-accent { color: #39d353; }

/* A flat border that turns green while the field has focus or the link is valid: the composer. */
.gl-gborder { border: 1px solid rgba(255,255,255,.1); background: var(--gb-fill, #161b22); transition: border-color .2s ease; }
.gl-gborder[data-live="true"] { border-color: rgba(57,211,83,.35); }
.gl-gborder:focus-within { border-color: rgba(57,211,83,.6); }
.gl-gborder[data-invalid="true"] { border-color: rgba(251,113,133,.75); }

/* Primary buttons carry a sheen that crosses once on hover. */
.gl-sheen { position: relative; overflow: hidden; isolation: isolate; }
.gl-sheen::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 38%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); transform: translateX(-130%) skewX(-18deg); pointer-events: none; }
.gl-sheen:hover:not(:disabled)::after { animation: gl-sheen .8s ease-out; }

/* A light that travels along a rail. */
.gl-beam { position: relative; overflow: hidden; }
.gl-beam::after { content: ""; position: absolute; background: linear-gradient(90deg, transparent, rgba(255,255,255,.85), transparent); }
.gl-beam-x::after { top: 0; bottom: 0; left: 0; width: 14%; animation: gl-travel 5.5s ease-in-out infinite; }
.gl-beam-y::after { left: 0; right: 0; top: 0; height: 14%; background: linear-gradient(180deg, transparent, rgba(255,255,255,.85), transparent); animation: gl-travel-y 5.5s ease-in-out infinite; }

.gl-reveal { opacity: 0; transform: translate3d(0, 16px, 0); transition: opacity .7s cubic-bezier(.22,1,.36,1) var(--d, 0ms), transform .7s cubic-bezier(.22,1,.36,1) var(--d, 0ms); }
.gl-reveal.is-in { opacity: 1; transform: none; }

.gl-expand { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .38s cubic-bezier(.22,1,.36,1); }
.gl-expand[data-open="true"] { grid-template-rows: 1fr; }
.gl-expand > div { min-height: 0; overflow: hidden; }

.gl-spot { --mx: 50%; --my: 50%; }
.gl-spot::before, .gl-spot::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; transition: opacity .35s ease; }
.gl-spot::before { background: radial-gradient(340px circle at var(--mx) var(--my), rgba(255,255,255,.055), transparent 65%); }
.gl-spot::after { padding: 1px; background: radial-gradient(240px circle at var(--mx) var(--my), rgba(255,255,255,.3), transparent 65%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; }
.gl-spot:hover::before, .gl-spot:hover::after, .gl-spot:focus-visible::before, .gl-spot:focus-visible::after { opacity: 1; }

/* The chat input: its border turns green while it has focus. */
.gl-ask { position: relative; transition: border-color .2s ease, box-shadow .25s ease; }
.gl-ask:focus-within { border-color: rgba(57,211,83,.55); }

@media (prefers-reduced-motion: reduce) {
  .gl-rise, .gl-fade, .gl-blur, .gl-skel::after, .gl-dot, .gl-line, .gl-pop, .gl-ph, .gl-ping, .gl-caret::after, .gl-beam::after, .gl-sheen:hover:not(:disabled)::after { animation: none !important; }
  .gl-dot { opacity: .7; }
  .gl-caret::after { opacity: 1; }
  .gl-reveal { opacity: 1; transform: none; transition: none; }
  .gl-expand, .gl-ask, .gl-gborder { transition: none; }
  .gl-spot::before, .gl-spot::after { transition: none; }
  .gl-root *, .gl-root *::before, .gl-root *::after, .gl-sheet, .gl-sheet *, .gl-sheet *::before, .gl-sheet *::after { transition-duration: .01ms !important; scroll-behavior: auto !important; }
}
/* ── Compact desktop scale ────────────────────────────────────────────────────
   Closer to framer.com: spacing utilities at 80% (h-10 is 32px), matching the other app pages. Only for a mouse or
   trackpad at 640px and up, so phones and tablets keep the bigger touch targets. */
@media (min-width: 640px) and (pointer: fine) {
  .gl-root, .gl-sheet, .gl-menu { --spacing: .2rem; }
  .gl-root :is(.os-nav, .os-nav-sheet, .os-pal) { --spacing: .25rem; }
}
`

// ────────────────────────────────────────────────────────────────────────────
// Shared pieces
// ────────────────────────────────────────────────────────────────────────────

/** Primary action: the one control per view that carries the brand lime. */
const LIME_BTN =
  "gl-sheen h-10 gap-2 rounded-[6px] bg-[#39d353] px-4 text-[13px] font-semibold text-neutral-950 hover:bg-[#56d364] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d1117] active:scale-[0.98]"

/** The Analyze button: a deeper lime than the brand one, with the same dark label (6.4:1), so it anchors the page without glaring. */
const ANALYZE_BTN =
  "gl-sheen h-10 gap-2 rounded-[6px] bg-[#39d353] px-4 text-[13px] font-semibold text-neutral-950 hover:bg-[#56d364] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d1117] active:scale-[0.98]"

const OUTLINE_BTN =
  "h-10 gap-2 rounded-[6px] border-white/[0.12] bg-white/[0.03] px-4 text-[13px] font-medium text-neutral-100 hover:border-white/20 hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.98]"

/** Small bordered actions on a row (40px touch target on phones, 32px from lg). */
const ACTION_BTN =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-white/10 bg-white/[0.02] px-3 text-[12px] font-medium text-neutral-300 transition-[background-color,border-color,color,transform] duration-150 hover:border-white/20 hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 active:scale-[0.97] lg:h-8"

const CHIP = "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 text-[11.5px] font-medium"

const PANEL = "rounded-[6px] border border-white/[0.08] bg-[#161b22] shadow-none"

function GitLenseMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M12 3 19 8v8l-7 5-7-5V8l7-5Z" stroke={BRAND} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="1.8" fill={BRAND} />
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

function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("gl-skel block rounded-[4px]", className)} />
}

/** Small mono caption used for every section title. */
function Caption({ children, className, as: Tag = "p" }: { children: ReactNode; className?: string; as?: "p" | "h2" | "h3" | "span" }) {
  return <Tag className={cn("font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400", className)}>{children}</Tag>
}

/** A tinted square holding an icon. Every colour in the page comes from a tone, so a tone always means the same thing. */
function ToneIcon({ icon: Icon, tone, className, iconClassName }: { icon: LucideIcon; tone: Tone; className?: string; iconClassName?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border", TONES[tone].icon, className)}>
      <Icon className={cn("h-[18px] w-[18px]", iconClassName)} strokeWidth={2} />
    </span>
  )
}

function ToneChip({ tone, icon: Icon, children, className }: { tone: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn(CHIP, TONES[tone].chip, className)}>
      {Icon && <Icon aria-hidden="true" className="h-3 w-3 shrink-0" strokeWidth={2.25} />}
      {children}
    </span>
  )
}

/** Eyebrow, title and one line of explanation: the head of every section on the page. */
function SectionHead({ eyebrow, title, desc, tone = "sky", aside, id }: { eyebrow: string; title: string; desc?: string; tone?: Tone; aside?: ReactNode; id?: string }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <Caption as="span" className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", TONES[tone].dot)} />
          {eyebrow}
        </Caption>
        <h2 id={id} className="mt-2 text-balance text-[18px] font-semibold leading-tight tracking-normal text-white sm:text-[20px]">
          {title}
        </h2>
        {desc && <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-neutral-400">{desc}</p>}
      </div>
      {aside}
    </div>
  )
}

function Panel({
  title,
  icon,
  tone = "sky",
  aside,
  delay = 0,
  className,
  children,
}: {
  title: string
  icon: LucideIcon
  tone?: Tone
  aside?: ReactNode
  delay?: number
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn("gl-rise", PANEL, className)} style={cssVars({ "--d": `${delay}ms` })}>
      <section>
        <header className="flex min-h-[52px] items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-2.5 sm:px-5">
          <h3 className="flex items-center gap-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-300">
            <Icon2 icon={icon} tone={tone} />
            {title}
          </h3>
          {aside}
        </header>
        <CardContent className="p-4 sm:p-5">{children}</CardContent>
      </section>
    </Card>
  )
}

/** The small icon at the start of a panel title. */
function Icon2({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  return <Icon aria-hidden="true" className={cn("h-4 w-4 shrink-0", TONES[tone].text)} strokeWidth={2} />
}

/** Compact level picker built on the shadcn dropdown (radio items), used where the level cards would not fit. */
function LevelMenu({ value, onChange, className, short }: { value: Level; onChange: (l: Level) => void; className?: string; short?: boolean }) {
  const current = LEVELS.find((l) => l.id === value) ?? LEVELS[1]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`Explanation level: ${value}. Change level`}
          className={cn(OUTLINE_BTN, "justify-between gap-2 px-3 lg:h-9", className)}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", TONES[current.tone].dot)} />
            <span className={cn("text-neutral-400 max-[359px]:hidden", short && "hidden")}>Level</span>
            <span className="truncate">{value}</span>
          </span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-400" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        collisionPadding={16}
        className="gl-menu w-[min(320px,calc(100vw-2rem))] min-w-0 rounded-[6px] border-white/10 bg-[#161b22] p-1.5"
      >
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as Level)}>
          {LEVELS.map((l) => (
            <DropdownMenuRadioItem key={l.id} value={l.id} className="items-start rounded-[6px] py-2 pl-2.5 pr-8 focus:bg-white/[0.07]">
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-neutral-100">{l.id}</span>
                <span className="mt-0.5 block text-[11.5px] leading-snug text-neutral-400">{l.tagline}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Icon button that copies text and confirms with a check for a moment. */
function CopyButton({ text, label, className, children }: { text: string; label: string; className?: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
    },
    []
  )
  async function copy() {
    if (!(await copyText(text))) return
    setCopied(true)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1600)
  }
  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={label}
        title={copied ? "Copied" : label}
        className={cn(ACTION_BTN, "w-10 px-0 lg:w-8", children ? "w-auto px-2.5 lg:w-auto" : "", className)}
      >
        {copied ? <Check key="ok" aria-hidden="true" className="gl-pop h-4 w-4 text-emerald-300" strokeWidth={2.25} /> : <Copy aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        {children}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </>
  )
}

function RepoAvatar({ owner, size = 44, className }: { owner: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-white/10 bg-neutral-800 font-mono text-[12.5px] font-semibold uppercase text-neutral-300",
        className
      )}
      style={{ width: size, height: size }}
    >
      {owner.slice(0, 1)}
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl(owner, size * 2)}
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

function Stat({ icon: Icon, tone, label, value, hint }: { icon: LucideIcon; tone: Tone; label: string; value: ReactNode; hint?: string }) {
  return (
    <div title={hint} className="rounded-[6px] border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-neutral-400">
        <Icon aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0", TONES[tone].text)} strokeWidth={2} />
        <span className="truncate font-mono text-[11px] font-semibold uppercase tracking-[0.04em] sm:tracking-[0.12em]">{label}</span>
      </dt>
      <dd className="mt-1 truncate font-mono text-[13px] font-semibold tabular-nums text-neutral-50 sm:text-[15px]">{value}</dd>
    </div>
  )
}

/** A circular progress ring with the count in the middle. */
function Ring({ value, max, tone, size = 44, label }: { value: number; max: number; tone: Tone; size?: number; label: string }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const stroke = { sky: "#79c0ff", violet: "#d2a8ff", amber: "#d29922", rose: "#ff7b72", lime: BRAND }[tone]
  return (
    <span
      role="img"
      aria-label={label}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="3" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (max ? value / max : 0))}
          style={{ transition: "stroke-dashoffset .6s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      <span aria-hidden="true" className="absolute font-mono text-[11.5px] font-semibold tabular-nums text-neutral-100">
        {value}
      </span>
    </span>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// First visit: composer · level cards · popular repos · how it works · Hunt
// ────────────────────────────────────────────────────────────────────────────

/** Static class strings per tone for gradient tiles and bars, so Tailwind sees every one of them. */
const GRAD: Record<Tone, string> = {
  sky: "border-sky-400/30 bg-sky-400/[0.14] text-sky-100",
  violet: "border-violet-400/30 bg-violet-400/[0.14] text-violet-100",
  amber: "border-amber-400/30 bg-amber-400/[0.12] text-amber-100",
  rose: "border-rose-400/30 bg-rose-400/[0.12] text-rose-100",
  lime: "border-[#39d353]/30 bg-[#39d353]/[0.12] text-[#d2ffd9]",
}

/** What step one reads like at each level, so the choice is something you can see and not just a label. */
const LEVEL_SAMPLE: Record<Level, { text: string; command?: string }> = {
  Explorer: {
    text: "A fork is your own copy of the project on GitHub. Click Fork, then copy the clone link and paste this into a terminal.",
    command: "git clone https://github.com/YOUR-USERNAME/repo.git",
  },
  Architect: {
    text: "Fork, clone and add upstream. Install from the repo root so workspace packages link correctly.",
    command: "git remote add upstream https://github.com/OWNER/repo.git",
  },
  Veteran: { text: "Standard fork flow. Check for a CLA or DCO bot before you push: it blocks the first pull request until you sign." },
}

const TRUST: { icon: LucideIcon; tone: Tone; text: string }[] = [
  { icon: FileSearch, tone: "sky", text: "Reads real files, not just the README" },
  { icon: ShieldCheck, tone: "lime", text: "Every file path checked against the tree" },
  { icon: Terminal, tone: "amber", text: "Commands you can copy" },
]

const HOW_ICONS: LucideIcon[] = [ClipboardPaste, FileSearch, Route, MessageSquare]

function LevelCards({ value, onChange }: { value: Level; onChange: (l: Level) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  // A radio group is one tab stop; the arrow keys move the choice and the focus together.
  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const i = LEVELS.findIndex((l) => l.id === value)
    let next = -1
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % LEVELS.length
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i + LEVELS.length - 1) % LEVELS.length
    else if (e.key === "Home") next = 0
    else if (e.key === "End") next = LEVELS.length - 1
    if (next < 0) return
    e.preventDefault()
    onChange(LEVELS[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label="Explanation level" onKeyDown={onKeyDown} className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
      {LEVELS.map((l, i) => {
        const on = l.id === value
        const t = TONES[l.tone]
        return (
          <button
            key={l.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(l.id)}
            className={cn(
              "group relative flex items-start gap-3 overflow-hidden rounded-[6px] border p-3.5 text-left outline-none transition-[border-color,background-color,transform] duration-200 focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.99] sm:flex-col sm:gap-3.5 sm:p-4",
              on ? cn(t.border, t.soft) : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.18] hover:bg-white/[0.045]"
            )}
          >
            <span aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-px transition-opacity duration-200", t.bar, on ? "opacity-90" : "opacity-0")} />
            <span aria-hidden="true" className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border transition-transform duration-300 group-hover:scale-105", on ? GRAD[l.tone] : t.icon)}>
              <l.icon className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold tracking-normal text-white">{l.id}</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-neutral-400">{l.tagline}</span>
              <span className={cn("mt-2 block text-[12.5px] italic leading-snug", on ? t.text : "text-neutral-400")}>&ldquo;{l.quote}&rdquo;</span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-[4px] border transition-[opacity,transform] duration-200",
                on ? cn("scale-100 opacity-100", t.icon) : "scale-75 border-white/10 opacity-0"
              )}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          </button>
        )
      })}
    </div>
  )
}

function LevelSample({ level }: { level: Level }) {
  const l = LEVELS.find((x) => x.id === level) ?? LEVELS[1]
  const t = TONES[l.tone]
  const s = LEVEL_SAMPLE[level]
  return (
    <div key={level} className={cn("gl-rise mt-3 rounded-[6px] border p-3.5 text-left sm:p-4", t.border, t.soft)}>
      <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <span className={cn("font-mono text-[11px] font-semibold uppercase tracking-[0.14em]", t.text)}>Sample</span>
        <span className="text-[12px] text-neutral-400">Step 1, fork and clone, as written for {level}</span>
      </p>
      <p className="mt-2 text-[13.5px] leading-relaxed text-neutral-100">{s.text}</p>
      {s.command && (
        <code className="mt-2.5 block rounded-[6px] border border-white/10 bg-black/40 px-3 py-2 font-mono text-[12px] leading-snug text-neutral-100 [overflow-wrap:anywhere]">
          <span aria-hidden="true" className="select-none text-neutral-500">
            ${" "}
          </span>
          {s.command}
        </code>
      )}
    </div>
  )
}

type ParsedRepoInput = NonNullable<ReturnType<typeof parseRepoInput>>

function ComposerSubmitButton({ busy, bar }: { busy: boolean; bar: boolean }) {
  return (
    <Button type="submit" disabled={busy} className={cn(ANALYZE_BTN, "h-12 shrink-0 px-5 sm:h-12", bar ? "flex-1 md:flex-none" : "w-full sm:w-auto")}>
      {busy ? (
        <>
          <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-950/25 border-t-neutral-950 motion-reduce:[animation-duration:3s]" />
          Analyzing
        </>
      ) : (
        <>
          Analyze
          <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
        </>
      )}
    </Button>
  )
}

function ComposerFieldAction({ value, onClear, onPaste }: { value: string; onClear: () => void; onPaste: () => void }) {
  return value ? (
    <button
      type="button"
      onClick={onClear}
      aria-label="Clear the URL"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-neutral-400 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
    >
      <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
    </button>
  ) : (
    <button
      type="button"
      onClick={onPaste}
      aria-label="Paste from the clipboard"
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-white/10 bg-white/[0.03] px-2.5 text-[12px] font-medium text-neutral-200 outline-none transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
    >
      <ClipboardPaste aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      <span className="hidden sm:inline">Paste</span>
    </button>
  )
}

function ComposerField({
  inputId,
  value,
  onChange,
  invalid,
  inputRef,
  onClear,
  onPaste,
}: {
  inputId: string
  value: string
  onChange: (value: string) => void
  invalid: boolean
  inputRef: RefObject<HTMLInputElement | null>
  onClear: () => void
  onPaste: () => void
}) {
  return (
    <div
      className={cn(
        "flex h-12 min-w-0 items-center gap-2 rounded-[6px] border bg-[#0d1117] pl-3.5 pr-1.5 transition-colors focus-within:ring-2 sm:gap-2.5",
        invalid ? "border-rose-500/60 focus-within:border-rose-400 focus-within:ring-rose-400/20" : "border-white/[0.09] focus-within:border-white/50 focus-within:ring-white/15"
      )}
    >
      <span aria-hidden="true" className="shrink-0 select-none text-[13px] font-semibold leading-none text-[#39d353]">$</span>
      <label htmlFor={inputId} className="sr-only">GitHub repository or issue URL</label>
      <Input
        id={inputId}
        ref={inputRef}
        type="text"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="github.com/owner/repo"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${inputId}-hint` : undefined}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-base sm:text-[13.5px] tracking-[-0.02em] text-neutral-50 shadow-none sm:tracking-normal placeholder:text-[#7d8590] focus-visible:border-0 focus-visible:ring-0 aria-invalid:border-0 aria-invalid:ring-0 sm:text-[13.5px] dark:bg-transparent"
      />
      <ComposerFieldAction value={value} onClear={onClear} onPaste={onPaste} />
    </div>
  )
}

function ComposerInputRow({
  variant,
  inputId,
  value,
  onChange,
  invalid,
  busy,
  level,
  onLevel,
  inputRef,
  onClear,
  onPaste,
}: {
  variant: "hero" | "bar"
  inputId: string
  value: string
  onChange: (value: string) => void
  invalid: boolean
  busy: boolean
  level: Level
  onLevel: (level: Level) => void
  inputRef: RefObject<HTMLInputElement | null>
  onClear: () => void
  onPaste: () => void
}) {
  const bar = variant === "bar"
  return (
    <div className={cn("flex flex-col gap-2", bar ? "md:flex-row md:items-center" : "sm:flex-row sm:items-center")}>
      <div className={bar ? "min-w-0 md:flex-1" : "min-w-0 sm:flex-1"}>
        <ComposerField inputId={inputId} value={value} onChange={onChange} invalid={invalid} inputRef={inputRef} onClear={onClear} onPaste={onPaste} />
      </div>
      {bar ? (
        <div className="flex gap-2">
          <LevelMenu value={level} onChange={onLevel} className="h-12 flex-1 md:w-[172px] md:flex-none lg:h-12" />
          <ComposerSubmitButton busy={busy} bar />
        </div>
      ) : <ComposerSubmitButton busy={busy} bar={false} />}
    </div>
  )
}

function ComposerFeedback({
  inputId,
  invalid,
  parsed,
  pasteFailed,
}: {
  inputId: string
  invalid: boolean
  parsed: ParsedRepoInput | null
  pasteFailed: boolean
}) {
  if (invalid) {
    return (
      <p id={`${inputId}-hint`} role="alert" className="mt-2.5 px-1.5 text-left text-[12px] text-rose-300">
        Enter a GitHub repository, like github.com/vercel/next.js
      </p>
    )
  }
  if (parsed) {
    return (
      <p className="gl-fade mt-2.5 flex min-w-0 items-center gap-2 px-1.5 text-left text-[12px] text-neutral-300">
        <RepoAvatar key={parsed.owner} owner={parsed.owner} size={20} className="rounded-[4px]" />
        <span className="min-w-0 truncate font-mono">
          <span className="text-neutral-400">{parsed.owner}/</span>
          {parsed.repo}
        </span>
        {parsed.item && (
          <ToneChip tone={parsed.item.kind === "pull" ? "violet" : "sky"} icon={parsed.item.kind === "pull" ? GitPullRequest : CircleDot} className="h-6">
            {parsed.item.kind === "pull" ? "PR" : "Issue"} #{parsed.item.number}
          </ToneChip>
        )}
        <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[#7ee787]">
          <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.5} /> Ready
        </span>
      </p>
    )
  }
  if (pasteFailed) {
    return (
      <p role="status" className="mt-2.5 px-1.5 text-left text-[12px] text-neutral-400">
        The browser blocked clipboard access. Paste into the field with Ctrl+V or a long press.
      </p>
    )
  }
  return null
}

function ComposerReaderLevel({ variant, level, onLevel }: { variant: "hero" | "bar"; level: Level; onLevel: (level: Level) => void }) {
  if (variant === "bar") return null
  return (
    <div className="mt-3 border-t border-white/[0.07] pt-4 sm:mt-4 sm:pt-5">
      <div className="mb-3 flex flex-col gap-1 text-left sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <Caption as="h2" className="text-neutral-200">Who is reading?</Caption>
        <p className="text-[12.5px] text-neutral-400">Everyone starts somewhere. Pick the voice that fits you today.</p>
      </div>
      <LevelCards value={level} onChange={onLevel} />
      <LevelSample level={level} />
    </div>
  )
}

/** "hero" is the first-visit control panel with the level cards; "bar" is the one-row version kept above a result. */
function Composer({
  variant,
  inputId,
  value,
  onChange,
  onSubmit,
  busy,
  invalid,
  level,
  onLevel,
  note,
}: {
  variant: "hero" | "bar"
  inputId: string
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  busy: boolean
  invalid: boolean
  level: Level
  onLevel: (l: Level) => void
  note?: ReactNode
}) {
  const bar = variant === "bar"
  const parsed = useMemo(() => parseRepoInput(value), [value])
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [pasteFailed, setPasteFailed] = useState(false)

  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) onChange(text.slice(0, 300))
      setPasteFailed(false)
    } catch {
      setPasteFailed(true)
    }
    inputRef.current?.focus()
  }

  const clear = () => {
    onChange("")
    inputRef.current?.focus()
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      <div
        data-live={Boolean(parsed) || undefined}
        data-invalid={invalid || undefined}
        className={cn("gl-gborder", bar ? "rounded-[6px] p-2 sm:p-2.5" : "rounded-[6px] p-2.5 sm:p-3")}
        style={cssVars({ "--gb-fill": "#161b22" })}
      >
        <ComposerInputRow
          variant={variant}
          inputId={inputId}
          value={value}
          onChange={onChange}
          invalid={invalid}
          busy={busy}
          level={level}
          onLevel={onLevel}
          inputRef={inputRef}
          onClear={clear}
          onPaste={() => void paste()}
        />
        <ComposerFeedback inputId={inputId} invalid={invalid} parsed={parsed} pasteFailed={pasteFailed} />
        {note}
        <ComposerReaderLevel variant={variant} level={level} onLevel={onLevel} />
      </div>
    </form>
  )
}

function Hero({ composer }: { composer: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <div className="gl-rise inline-flex items-center gap-2.5 rounded-[4px] border border-white/10 bg-white/[0.03] py-1 pl-1 pr-3.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#161b22] ring-1 ring-[#39d353]/35">
          <GitLenseMark className="h-4 w-4" />
        </span>
        <span className="text-[13px] font-semibold tracking-normal text-white">GitLense</span>
        <span aria-hidden="true" className="h-3.5 w-px bg-white/15" />
        <span className="text-[12px] text-neutral-300">Open-source onboarding</span>
      </div>
      <h1 className="gl-blur mt-5 text-balance text-[28px] font-semibold leading-[1.15] tracking-normal text-white sm:text-[32px] lg:text-[36px]" style={cssVars({ "--d": "40ms" })}>
        Understand any repo.
        <br className="hidden sm:block" /> <span className="gl-accent">Ship your first PR.</span>
      </h1>
      <p className="gl-rise mx-auto mt-4 max-w-xl text-pretty text-[13px] leading-relaxed text-neutral-400 sm:text-[13px]" style={cssVars({ "--d": "130ms" })}>
        Paste a GitHub URL. GitLense reads the real files and maps every step from fork to merged pull request, written for your level.
      </p>
      <div className="gl-rise mt-7 sm:mt-9" style={cssVars({ "--d": "210ms" })}>
        {composer}
        <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[12px] text-neutral-400">
          {TRUST.map((t) => (
            <li key={t.text} className="flex items-center gap-1.5">
              <t.icon aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0", TONES[t.tone].text)} strokeWidth={2} />
              {t.text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

// ── Popular repos ────────────────────────────────────────────────────────────

function PopularCard({ repo, desc, lang, tag, index, onPick }: PopularRepo & { index: number; onPick: (repo: string) => void }) {
  const [owner, name] = repo.split("/")
  return (
    <li className="gl-rise" style={cssVars({ "--d": `${index * 45}ms` })}>
      <button
        type="button"
        onClick={() => onPick(repo)}
        className="group flex w-full items-center gap-3 rounded-[4px] p-2.5 text-left outline-none transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-white/50 active:bg-white/[0.07]"
      >
        <RepoAvatar owner={owner} size={36} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-[13px] font-semibold">
              <span className="text-neutral-400">{owner}/</span>
              <span className="text-neutral-50">{name}</span>
            </span>
            <span className="shrink-0 text-[11px] text-neutral-400">{tag}</span>
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-neutral-400">
            {desc}
            <span className="sr-only">. Fills in the URL field.</span>
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-1.5 text-[11.5px] text-neutral-400 sm:inline-flex">
          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: langColor(lang) }} />
          {lang}
        </span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-600 transition-colors group-hover:text-neutral-200" />
      </button>
    </li>
  )
}

function PopularRepos({ onPick }: { onPick: (repo: string) => void }) {
  const picks = usePopular()
  const [turns, setTurns] = useState(0)
  return (
    <section aria-labelledby="gl-popular">
      <SectionHead
        id="gl-popular"
        eyebrow="Popular"
        title="Start with a repo people use"
        desc="A new set each visit. Pick one to fill in the URL, then press Analyze."
        tone="lime"
        aside={
          <button
            type="button"
            onClick={() => {
              setTurns((n) => n + 1)
              shufflePopular()
            }}
            className={cn(ACTION_BTN, "self-start px-3.5 sm:self-auto")}
          >
            <Shuffle aria-hidden="true" className="h-4 w-4 transition-transform duration-500" style={{ transform: `rotate(${turns * 180}deg)` }} />
            Shuffle
          </button>
        }
      />
      {picks ? (
        <ul className="grid grid-cols-1 gap-x-3 gap-y-0.5 rounded-[6px] border border-white/[0.08] bg-[#161b22] p-2 sm:grid-cols-2">
          {picks.map((r, i) => (
            <PopularCard key={r.repo} {...r} index={i} onPick={onPick} />
          ))}
        </ul>
      ) : (
        <ul aria-hidden="true" className="grid grid-cols-1 gap-x-3 gap-y-0.5 rounded-[6px] border border-white/[0.08] bg-[#161b22] p-2 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <Skeleton className="h-[58px] rounded-[4px]" />
            </li>
          ))}
        </ul>
      )}
      <span role="status" className="sr-only">
        {turns > 0 ? "Showing a new set of repositories" : ""}
      </span>
    </section>
  )
}

// ── How it works ─────────────────────────────────────────────────────────────

function MiniFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-[6px] border border-white/[0.07] bg-[#0d1117] p-2.5 font-mono text-[11px] text-neutral-300", className)}>{children}</div>
}

/** Four tiny pictures of the product, one per step. They are decoration, so assistive tech skips them. */
const HOW_VISUALS: ReactNode[] = [
  <MiniFrame key="paste">
    <div className="flex items-center gap-2 rounded-[6px] border border-sky-400/30 bg-sky-400/[0.07] px-2 py-1.5">
      <SiGithub className="h-3 w-3 shrink-0 text-neutral-300" />
      <span className="gl-caret min-w-0 truncate text-neutral-100">github.com/vercel/next.js</span>
    </div>
    <div className="mt-2 flex items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-neutral-500">
        {LEVELS.map((l) => (
          <span key={l.id} className={cn("h-2 w-2 rounded-full", TONES[l.tone].dot)} />
        ))}
        your level
      </span>
      <span className="shrink-0 rounded-[4px] bg-[#39d353] px-2 py-1 text-[11px] font-semibold text-neutral-950">Analyze</span>
    </div>
  </MiniFrame>,
  <MiniFrame key="read">
    <ul className="space-y-1.5">
      {["package.json", "CONTRIBUTING.md", ".github/workflows", "packages/next/src"].map((f, i) => (
        <li key={f} className="gl-line flex items-center gap-2" style={{ animationDelay: `${i * 90}ms` }}>
          <FileCode2 className="h-3 w-3 shrink-0 text-violet-300" />
          <span className="min-w-0 truncate">{f}</span>
          <Check className="ml-auto h-3 w-3 shrink-0 text-violet-300" strokeWidth={2.5} />
        </li>
      ))}
    </ul>
  </MiniFrame>,
  <MiniFrame key="roadmap">
    <div className="flex items-center gap-1">
      {PHASES.map((p) => (
        <span key={p.label} className={cn("h-1.5 flex-1 rounded-full", TONES[p.tone].bar)} />
      ))}
    </div>
    <div className="mt-2 grid grid-cols-4 gap-1 text-[11px] font-semibold uppercase tracking-wider">
      {PHASES.map((p) => (
        <span key={p.label} className={TONES[p.tone].text}>
          {p.label}
        </span>
      ))}
    </div>
    <p className="mt-2 text-neutral-400">9 steps, fork to merged PR</p>
  </MiniFrame>,
  <MiniFrame key="chat">
    <p className="ml-auto w-fit max-w-full truncate rounded-[6px] rounded-br-sm bg-white/[0.09] px-2 py-1 text-neutral-100">How do I run the tests?</p>
    <div className="mt-1.5 rounded-[6px] border border-[#39d353]/25 bg-[#39d353]/[0.06] p-2">
      <p className="font-sans text-[11.5px] font-medium text-neutral-100">Run the suite from the repo root.</p>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <span className="rounded border border-white/10 bg-black/30 px-1.5 py-0.5">$ pnpm test</span>
        <span className="rounded border border-sky-400/25 bg-sky-400/10 px-1.5 py-0.5 text-sky-200">package.json</span>
      </div>
    </div>
  </MiniFrame>,
]

function HowItWorks() {
  return (
    <section aria-labelledby="gl-how">
      <SectionHead id="gl-how" eyebrow="How it works" title="Four steps, no guesswork" desc="From a pasted link to a plan you can follow, built from the repository itself." tone="amber" />
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {HOW_IT_WORKS.map((s, i) => {
          const t = TONES[s.tone]
          return (
            <li key={s.title} className="h-full">
              <Reveal delay={i * 80} className="h-full">
                <div className="relative flex h-full flex-col overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#161b22] p-4 sm:p-5">
                  <span aria-hidden="true" className={cn("absolute inset-x-5 top-0 h-px opacity-70", t.bar)} />
                  <div className="flex items-center justify-between">
                    <ToneIcon icon={HOW_ICONS[i]} tone={s.tone} className="h-10 w-10" />
                    <span aria-hidden="true" className={cn("font-mono text-[22px] font-semibold leading-none tabular-nums", t.text)}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="mt-4 text-[13.5px] font-semibold tracking-normal text-white">{s.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-400">{s.desc}</p>
                  <div aria-hidden="true" className="mt-4 flex flex-1 flex-col justify-end">
                    {HOW_VISUALS[i]}
                  </div>
                </div>
              </Reveal>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// ── Next step: Hunt ──────────────────────────────────────────────────────────

function HuntCta({ repo }: { repo?: string }) {
  return (
    <Reveal>
      <aside
        className="flex flex-col gap-4 rounded-[6px] border border-white/[0.08] bg-[#161b22] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        aria-labelledby="gl-hunt"
      >
        <div className="min-w-0">
          <Caption as="span" className="flex items-center gap-2">
            <Compass aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />
            Next
          </Caption>
          <h2 id="gl-hunt" className="mt-2 text-[13px] font-semibold leading-snug text-white [overflow-wrap:anywhere]">
            {repo ? `Pick an issue in ${repo}` : "Pick an issue to work on"}
          </h2>
          <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-neutral-400">
            Hunt lists open issues you can take on. Paste one back here and GitLense explains it.
          </p>
        </div>
        <Button asChild className={cn(LIME_BTN, "w-full shrink-0 sm:w-auto")}>
          {/* A new tab, so the analysis on this page is still here when you come back. */}
          <a href="/hunt" target="_blank" rel="noopener noreferrer">
            Open Hunt
            <ArrowUpRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </Button>
      </aside>
    </Reveal>
  )
}

function StatePanel({ title, message, children }: { title: string; message: ReactNode; children?: ReactNode }) {
  return (
    <div role="alert" className="gl-rise mx-auto flex max-w-xl items-start gap-4 rounded-[6px] border border-white/[0.08] bg-[#161b22] p-5 sm:p-6">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-rose-500/25 bg-rose-500/10 text-rose-400">
        <AlertIcon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[13px] font-semibold leading-snug text-neutral-100">{title}</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-neutral-400">{message}</p>
        {children && <div className="mt-4 flex flex-wrap items-center gap-2.5">{children}</div>}
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Progress: the log fills as the server reports what it found
// ────────────────────────────────────────────────────────────────────────────

type PartState = "wait" | "write" | "done" | "fallback"

/** What the stream has reported so far. A bigger repository reports more, so its log is longer. */
interface Progress {
  run: number
  owner: string
  repo: string
  level: Level
  facts: Facts | null
  meta: RepoMeta
  overview: PartState
  roadmap: PartState
  /** Only for an issue or pull request link: which one, what GitHub said about it, and how the brief is going. */
  item?: { kind: "issue" | "pull"; number: number } | null
  issue?: IssueFacts | null
  brief?: PartState
}

const SIZE_LABEL: Record<Facts["size"], string> = { tiny: "Tiny repo", small: "Small repo", medium: "Medium repo", large: "Large repo", huge: "Huge repo" }

const STAGES: { label: string; tone: Tone }[] = [
  { label: "Tree", tone: "lime" },
  { label: "Scan", tone: "lime" },
  { label: "Overview", tone: "lime" },
  { label: "Roadmap", tone: "lime" },
]

type StageState = "pending" | "active" | "done"
const partStage = (s: PartState): StageState => (s === "done" || s === "fallback" ? "done" : s === "write" ? "active" : "pending")

/** The languages as one proportional bar with a legend. It grows into place when it first appears. */
function LanguageBar({ languages, animate = false }: { languages: Facts["languages"]; animate?: boolean }) {
  const [grown, setGrown] = useState(!animate)
  useEffect(() => {
    if (grown) return
    const id = requestAnimationFrame(() => setGrown(true))
    return () => cancelAnimationFrame(id)
  }, [grown])
  if (languages.length === 0) return null
  return (
    <div>
      <div role="img" aria-label={`Languages: ${languages.map((l) => `${l.name} ${l.pct}%`).join(", ")}`} className="flex h-2 gap-px overflow-hidden rounded-full bg-white/[0.06]">
        {languages.map((l) => (
          <span key={l.name} className="h-full transition-[width] duration-700 ease-out" style={{ width: grown ? `${Math.max(l.pct, 1.5)}%` : 0, background: langColor(l.name) }} />
        ))}
      </div>
      <ul aria-hidden="true" className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px] text-neutral-300">
        {languages.map((l) => (
          <li key={l.name} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: langColor(l.name) }} />
            {l.name}
            <span className="font-mono tabular-nums text-neutral-400">{l.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function LogRow({ icon: Icon, label, status, children }: { icon: LucideIcon; label: string; status?: ReactNode; children: ReactNode }) {
  return (
    <li className="gl-line flex items-start gap-3 py-1.5">
      <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-white/10 bg-white/[0.03] text-neutral-400">
        <Icon className="h-3.5 w-3.5" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">{label}</p>
        <p className="text-[13px] leading-snug text-neutral-100 [overflow-wrap:anywhere]">{children}</p>
      </div>
      {status && <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center">{status}</span>}
    </li>
  )
}

const SPINNER = (
  <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/15 border-t-white motion-reduce:[animation-duration:3s]" />
)
const TICK = <Check aria-hidden="true" className="gl-pop h-4 w-4 text-[#39d353]" strokeWidth={2.75} />

interface ProgressWrite {
  id: string
  icon: LucideIcon
  tone: Tone
  label: string
  state: PartState
  text: Record<PartState, string>
}

function progressWrites(p: Progress): ProgressWrite[] {
  return [
    {
      id: "overview",
      icon: BookOpen,
      tone: "amber",
      label: "Overview",
      state: p.overview,
      text: { wait: "", write: `Explaining the project for the ${p.level} level`, done: "Purpose, architecture, stack and areas written", fallback: "" },
    },
    {
      id: "roadmap",
      icon: Route,
      tone: "lime",
      label: "Roadmap",
      state: p.roadmap,
      text: { wait: "", write: "Writing nine steps from fork to merged pull request", done: "Nine steps written for this repository", fallback: "Standard steps, filled in from the facts above" },
    },
  ]
}

function analysisProgressState(p: Progress, facts: Facts | null, lines: LogLine[], shown: number, elapsed: number) {
  const scanning = Boolean(facts) && shown < lines.length
  const stages: StageState[] = [
    facts ? "done" : "active",
    !facts ? "pending" : scanning ? "active" : "done",
    partStage(p.overview),
    partStage(p.roadmap),
  ]
  const writing = p.overview !== "done" || (p.roadmap !== "done" && p.roadmap !== "fallback")
  const status = !facts
    ? "Fetching the file tree"
    : scanning
      ? "Reading the structure"
      : writing
        ? "Writing the overview and the roadmap"
        : "Checking every file path"

  return { scanning, stages, status, slow: elapsed > 30_000 }
}

function AnalysisProgressHeader({ p, facts, meta, files, elapsed }: {
  p: Progress
  facts: Facts | null
  meta: RepoMeta
  files: number
  elapsed: number
}) {
  return (
    <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
      <RepoAvatar key={p.owner} owner={p.owner} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold tracking-normal text-white">
          <span className="text-neutral-400">{p.owner}/</span>
          {p.repo}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-neutral-400">
          {facts ? (
            <span className="gl-fade text-neutral-200">
              {SIZE_LABEL[facts.size]} · <span className="font-mono tabular-nums">{grouped(files)}</span> {files === 1 ? "file" : "files"}
            </span>
          ) : (
            <span>Connecting to GitHub</span>
          )}
          {typeof meta.stars === "number" && (
            <span className="gl-fade inline-flex items-center gap-1">
              <Star className="h-3 w-3 text-amber-300" strokeWidth={2.25} />
              {compact(meta.stars)}
            </span>
          )}
          {meta.primaryLanguage && (
            <span className="gl-fade inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: langColor(meta.primaryLanguage) }} />
              {meta.primaryLanguage}
            </span>
          )}
        </p>
      </div>
      <span className="shrink-0 rounded-[4px] border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[11.5px] tabular-nums text-neutral-300">{formatElapsed(elapsed)}</span>
    </div>
  )
}

function AnalysisProgressStages({ stages }: { stages: StageState[] }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5 px-4 pt-4 sm:gap-2 sm:px-5">
      {STAGES.map((stage, index) => {
        const state = stages[index]
        return (
          <li key={stage.label}>
            <span className={cn("block h-1.5 rounded-full", state === "pending" ? "bg-white/10" : cn(TONES[stage.tone].bar, state === "active" && "gl-beam gl-beam-x opacity-70"))} />
            <span className={cn("mt-1.5 flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider sm:text-[11px]", state === "pending" ? "text-neutral-400" : TONES[stage.tone].text)}>
              {state === "done" && <Check className="h-3 w-3 shrink-0" strokeWidth={3} />}
              <span className="truncate">{stage.label}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function AnalysisProgressLanguages({ facts }: { facts: Facts | null }) {
  if (!facts || facts.languages.length === 0) return null
  return (
    <div className="gl-fade px-4 pt-4 sm:px-5">
      <LanguageBar languages={facts.languages} animate />
    </div>
  )
}

function AnalysisProgressLog({ facts, lines, shown, scanning, writes, repoName }: {
  facts: Facts | null
  lines: LogLine[]
  shown: number
  scanning: boolean
  writes: ProgressWrite[]
  repoName: string
}) {
  return (
    <ul className="px-4 pb-3 pt-3 sm:px-5">
      {!facts && (
        <LogRow icon={FolderTree} label="File tree" status={SPINNER}>
          Fetching every path in {repoName}
        </LogRow>
      )}
      {lines.slice(0, shown).map(line => (
        <LogRow key={line.id} icon={line.icon} label={line.label}>
          {line.value}
        </LogRow>
      ))}
      {facts && !scanning && writes.map(write => (
        <LogRow
          key={write.id}
          icon={write.icon}
          label={write.label}
          status={write.state === "write" ? SPINNER : write.state === "wait" ? undefined : write.state === "fallback" ? <TriangleAlert aria-hidden="true" className="h-4 w-4 text-amber-300" strokeWidth={2.25} /> : TICK}
        >
          {write.text[write.state] || "Waiting to start"}
        </LogRow>
      ))}
    </ul>
  )
}

function AnalysisProgressNote({ facts, scanning }: { facts: Facts | null; scanning: boolean }) {
  if (!facts || scanning) return null
  const note = facts.size === "huge" || facts.size === "large"
    ? `A big repository: the most relevant files are read first${facts.skipped ? ` and ${grouped(facts.skipped)} generated or vendored paths are skipped` : ""}.`
    : facts.size === "tiny"
      ? "A small repository: everything fits, so every file can be considered."
      : "Real files are read, not just the README."

  return (
    <p className="gl-fade mx-4 mb-3 rounded-[6px] border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[12px] leading-relaxed text-neutral-400 sm:mx-5">
      {note}
    </p>
  )
}

function AnalysisProgressFooter({ slow, status, onCancel }: { slow: boolean; status: string; onCancel: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-2.5 sm:px-5">
      <p aria-hidden="true" className="min-w-0 text-[12px] text-neutral-400">
        {slow ? "Large repositories take longer. Still working." : status}
      </p>
      <Button type="button" variant="outline" onClick={onCancel} className={cn(OUTLINE_BTN, "h-9 shrink-0 px-3 text-[12.5px]")}>
        Cancel
      </Button>
    </div>
  )
}

function AnalysisProgress({ p, onCancel }: { p: Progress; onCancel: () => void }) {
  const { facts, meta } = p
  const [elapsed, setElapsed] = useState(0)
  const [shown, setShown] = useState(0)

  useEffect(() => {
    const start = performance.now()
    const id = window.setInterval(() => setElapsed(performance.now() - start), 250)
    return () => window.clearInterval(id)
  }, [])

  // The log lines come from the facts, so a bigger repository has more of them. They appear one after another
  // over about three seconds, whatever their number, so the log reads as work in progress and not as a dump.
  const lines = useMemo(() => (facts ? scanLines(facts) : []), [facts])
  useEffect(() => {
    if (lines.length === 0) return
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => setShown(lines.length))
      return () => cancelAnimationFrame(id)
    }
    const gap = Math.min(320, Math.max(110, 3200 / lines.length))
    let n = 0
    const id = window.setInterval(() => {
      n += 1
      setShown(n)
      if (n >= lines.length) window.clearInterval(id)
    }, gap)
    return () => window.clearInterval(id)
  }, [lines])

  const files = useCountUp(facts?.files ?? 0, Boolean(facts))
  const view = analysisProgressState(p, facts, lines, shown, elapsed)
  const writes = progressWrites(p)

  return (
    <div className={cn("gl-fade overflow-hidden", PANEL)}>
      <span role="status" className="sr-only">
        Analyzing {p.owner}/{p.repo}. {view.status}.
      </span>

      <div aria-hidden="true">
        <AnalysisProgressHeader p={p} facts={facts} meta={meta} files={files} elapsed={elapsed} />
        <AnalysisProgressStages stages={view.stages} />
        <AnalysisProgressLanguages facts={facts} />
        <AnalysisProgressLog facts={facts} lines={lines} shown={shown} scanning={view.scanning} writes={writes} repoName={`${p.owner}/${p.repo}`} />
        <AnalysisProgressNote facts={facts} scanning={view.scanning} />
      </div>

      <AnalysisProgressFooter slow={view.slow} status={view.status} onCancel={onCancel} />
    </div>
  )
}

type IssueProgressStage = { label: string; tone: Tone; state: StageState }

function getIssueProgressStages(kind: "issue" | "pull", issue: IssueFacts | null | undefined, facts: Facts | null, brief: PartState): IssueProgressStage[] {
  return [
    { label: kind === "pull" ? "Pull request" : "Issue", tone: "lime", state: issue ? "done" : "active" },
    { label: "Files", tone: "lime", state: !issue ? "pending" : facts ? "done" : "active" },
    { label: "Brief", tone: "lime", state: !facts ? "pending" : partStage(brief) },
  ]
}

function getIssueProgressStatus(noun: string, issue: IssueFacts | null | undefined, facts: Facts | null, brief: PartState, level: Level): string {
  if (!issue) return `Reading the ${noun} and its comments`
  if (!facts) return "Matching its words to file names"
  if (brief === "done") return "Checking every file path"
  return `Writing the brief for the ${level} level`
}

function getIssueThreadSummary(issue: IssueFacts | null | undefined): string {
  if (!issue) return ""
  const state = stateOf(issue)
  const labels = issue.labels.length ? issue.labels.slice(0, 3).map(label => label.name).join(", ") : ""
  return [state?.label, plural(issue.comments, "comment"), labels].filter(Boolean).join(" · ")
}

function IssueProgressHeader({ p, issue, number, elapsed }: { p: Progress; issue: IssueFacts | null | undefined; number: number; elapsed: number }) {
  return (
    <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
      <RepoAvatar key={p.owner} owner={p.owner} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold tracking-normal text-white">
          <span className="text-neutral-400">{p.owner}/</span>{p.repo}
          <span className="ml-1.5 font-mono font-medium text-neutral-300">#{number}</span>
        </p>
        <p className="mt-0.5 truncate text-[12px] text-neutral-400">{issue ? <span className="gl-fade text-neutral-200">{issue.title}</span> : "Connecting to GitHub"}</p>
      </div>
      <span className="shrink-0 rounded-[4px] border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[11.5px] tabular-nums text-neutral-300">{formatElapsed(elapsed)}</span>
    </div>
  )
}

function IssueProgressStages({ stages }: { stages: IssueProgressStage[] }) {
  return (
    <ol className="grid grid-cols-3 gap-1.5 px-4 pt-4 sm:gap-2 sm:px-5">
      {stages.map(stage => (
        <li key={stage.label}>
          <span className={cn("block h-1.5 rounded-full", stage.state === "pending" ? "bg-white/10" : cn(TONES[stage.tone].bar, stage.state === "active" && "gl-beam gl-beam-x opacity-70"))} />
          <span className={cn("mt-1.5 flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider sm:text-[11px]", stage.state === "pending" ? "text-neutral-400" : TONES[stage.tone].text)}>
            {stage.state === "done" ? <Check className="h-3 w-3 shrink-0" strokeWidth={3} /> : null}
            <span className="truncate">{stage.label}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

function IssueProgressItemRow({ kind, number, issue }: { kind: "issue" | "pull"; number: number; issue: IssueFacts | null | undefined }) {
  const isPull = kind === "pull"
  const itemLabel = isPull ? "Pull request" : "Issue"
  return (
    <LogRow icon={isPull ? GitPullRequest : CircleDot} label={itemLabel} status={issue ? TICK : SPINNER}>
      {issue ? `#${issue.number} ${issue.title}` : `Reading #${number} and its comments`}
    </LogRow>
  )
}

function IssueProgressThreadRow({ issue, thread }: { issue: IssueFacts | null | undefined; thread: string }) {
  if (!issue) return null
  return <LogRow icon={MessageSquare} label="Thread">{thread}</LogRow>
}

function IssueProgressFilesRow({ issue, facts, noun }: { issue: IssueFacts | null | undefined; facts: Facts | null; noun: string }) {
  if (!issue) return null
  const description = facts ? `${plural(facts.files, "file")} in the repository, matched against the ${noun}` : "Fetching the file tree"
  return <LogRow icon={FolderTree} label="Files" status={facts ? TICK : SPINNER}>{description}</LogRow>
}

function IssueProgressBriefRow({ facts, brief, level }: { facts: Facts | null; brief: PartState; level: Level }) {
  if (!facts) return null
  const writing = brief === "write" || brief === "wait"
  const complete = brief === "done" || brief === "fallback"
  const status = brief === "write" ? SPINNER : complete ? TICK : undefined
  return <LogRow icon={Sparkles} label="Brief" status={status}>{writing ? `Writing it for the ${level} level` : "Brief written"}</LogRow>
}

function IssueProgressLog({ kind, noun, number, issue, facts, brief, thread, level }: { kind: "issue" | "pull"; noun: string; number: number; issue: IssueFacts | null | undefined; facts: Facts | null; brief: PartState; thread: string; level: Level }) {
  return (
    <ul className="px-4 pb-3 pt-3 sm:px-5">
      <IssueProgressItemRow kind={kind} number={number} issue={issue} />
      <IssueProgressThreadRow issue={issue} thread={thread} />
      <IssueProgressFilesRow issue={issue} facts={facts} noun={noun} />
      <IssueProgressBriefRow facts={facts} brief={brief} level={level} />
    </ul>
  )
}

function IssueProgressFooter({ slow, status, onCancel }: { slow: boolean; status: string; onCancel: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-2.5 sm:px-5">
      <p aria-hidden="true" className="min-w-0 text-[12px] text-neutral-400">{slow ? "Taking longer than usual. Still working." : status}</p>
      <Button type="button" variant="outline" onClick={onCancel} className={cn(OUTLINE_BTN, "h-9 shrink-0 px-3 text-[12.5px]")}>Cancel</Button>
    </div>
  )
}

/** The log for an issue or pull request link: the item, the files its words point at, then the brief. */
function IssueProgress({ p, onCancel }: { p: Progress; onCancel: () => void }) {
  const { facts, issue } = p
  const kind = p.item?.kind ?? "issue"
  const noun = kind === "pull" ? "pull request" : "issue"
  const number = p.item?.number ?? 0
  const brief = p.brief ?? "wait"
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    const start = performance.now()
    const id = window.setInterval(() => setElapsed(performance.now() - start), 250)
    return () => window.clearInterval(id)
  }, [])

  const stages = getIssueProgressStages(kind, issue, facts, brief)
  const status = getIssueProgressStatus(noun, issue, facts, brief, p.level)
  const thread = getIssueThreadSummary(issue)
  const slow = elapsed > 30_000

  return (
    <div className={cn("gl-fade overflow-hidden", PANEL)}>
      <span role="status" className="sr-only">Reading {noun} {number} in {p.owner}/{p.repo}. {status}.</span>
      <div aria-hidden="true">
        <IssueProgressHeader p={p} issue={issue} number={number} elapsed={elapsed} />
        <IssueProgressStages stages={stages} />
        <IssueProgressLog kind={kind} noun={noun} number={number} issue={issue} facts={facts} brief={brief} thread={thread} level={p.level} />
      </div>
      <IssueProgressFooter slow={slow} status={status} onCancel={onCancel} />
    </div>
  )
}

/** Grey outlines of the result while it is being written, so the page does not jump when it arrives. */
function ResultSkeleton() {
  return (
    <div aria-hidden="true" className="mt-5 space-y-4 sm:mt-6">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[62px] rounded-[6px]" />
        ))}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className={cn("space-y-3 p-4 sm:p-5", PANEL)}>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-[92%]" />
          <Skeleton className="h-3.5 w-[70%]" />
        </div>
      ))}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Result: header · at a glance · roadmap · areas · files · stack
// ────────────────────────────────────────────────────────────────────────────

const BODY_TEXT = "max-w-[68ch] text-[13px] leading-[1.7] text-neutral-200"
const TONE_CYCLE: Tone[] = ["sky", "violet", "amber", "lime"]

/** A stable tone per name, so a technology keeps its colour from one visit to the next. */
function toneFor(name: string): Tone {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return TONE_CYCLE[h % TONE_CYCLE.length]
}

function Monogram({ name, tone, className }: { name: string; tone: Tone; className?: string }) {
  const letters = name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "?"
  return (
    <span aria-hidden="true" className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border font-mono text-[12.5px] font-semibold", GRAD[tone], className)}>
      {letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase()}
    </span>
  )
}

function Callout({ tone, icon: Icon, label, children }: { tone: Tone; icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className={cn("flex gap-2.5 rounded-[6px] border px-3 py-2.5", TONES[tone].icon, "text-neutral-100")}>
      <Icon aria-hidden="true" className={cn("mt-0.5 h-4 w-4 shrink-0", TONES[tone].text)} strokeWidth={2.25} />
      <p className="min-w-0 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
        <span className={cn("mr-1.5 font-semibold", TONES[tone].text)}>{label}.</span>
        {children}
      </p>
    </div>
  )
}

function Commands({ commands, className }: { commands: string[]; className?: string }) {
  if (commands.length === 0) return null
  return (
    <ul className={cn("space-y-2", className)}>
      {commands.map((c) => (
        <li key={c} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-[6px] border border-white/[0.08] bg-[#0d1117] pl-3 pr-1">
          <span aria-hidden="true" className="select-none py-2.5 font-mono text-[12px] leading-snug text-[#39d353]">
            $
          </span>
          <code className="py-2.5 font-mono text-[12px] leading-snug text-neutral-100 [overflow-wrap:anywhere]">{c}</code>
          <CopyButton text={c} label={`Copy command ${c}`} className="mt-0.5 border-transparent bg-transparent" />
        </li>
      ))}
    </ul>
  )
}

/** A file the reader can open: one tap explains it in the side sheet. */
function FileRow({ path, why, tone = "sky", onOpen, bare }: { path: string; why?: string; tone?: Tone; onOpen: () => void; bare?: boolean }) {
  const { dir, file } = splitPath(path)
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group flex min-w-0 items-start gap-3 p-3 text-left outline-none transition-[border-color,background-color] focus-visible:ring-2 focus-visible:ring-white/50",
        bare ? "w-full flex-1 rounded-[6px] hover:bg-white/[0.04] focus-visible:ring-inset" : "w-full rounded-[6px] border border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
      )}
    >
      <span aria-hidden="true" className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border", TONES[tone].icon)}>
        <FileCode2 className="h-4 w-4" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="sr-only">Explain </span>
        <span className="block font-mono text-[12px] leading-snug [overflow-wrap:anywhere]">
          <span className="text-neutral-400">
            <Breakable text={dir} />
          </span>
          <span className="font-semibold text-neutral-50">{file}</span>
        </span>
        {why && <span className="mt-1 block text-[12.5px] leading-relaxed text-neutral-300">{withInlineCode(why)}</span>}
      </span>
      <span aria-hidden="true" className="mt-0.5 hidden shrink-0 items-center gap-1 rounded-[4px] border border-white/10 px-2 py-1 text-[11.5px] font-medium text-neutral-300 transition-colors group-hover:border-white/25 group-hover:text-white sm:inline-flex">
        <Sparkles className="h-3 w-3" strokeWidth={2.25} />
        Explain
      </span>
    </button>
  )
}

function FileChips({ files, onFile, label }: { files: string[]; onFile: (path: string) => void; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-1.5">
      {files.map((p) => (
        <li key={p} className="min-w-0 max-w-full">
          <button
            type="button"
            onClick={() => onFile(p)}
            aria-label={`Explain ${p}`}
            className="group inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-[6px] border border-sky-400/20 bg-sky-400/[0.06] px-2.5 py-1 font-mono text-[11.5px] text-sky-100 outline-none transition-colors hover:border-sky-400/40 hover:bg-sky-400/[0.12] focus-visible:ring-2 focus-visible:ring-white/50"
          >
            <FileCode2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="min-w-0 truncate">{p}</span>
            <ArrowUpRight aria-hidden="true" className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
          </button>
        </li>
      ))}
    </ul>
  )
}

// ── Header ───────────────────────────────────────────────────────────────────

function CountStat({ icon, tone, label, n, hint }: { icon: LucideIcon; tone: Tone; label: string; n: number; hint: string }) {
  const v = useCountUp(n)
  return <Stat icon={icon} tone={tone} label={label} value={compact(v)} hint={hint} />
}

function LevelStaleNotice({ visible, subject, writtenFor, currentLevel, onRerun }: { visible: boolean; subject: "breakdown" | "brief"; writtenFor: Level; currentLevel: Level; onRerun: () => void }) {
  if (!visible) return null
  return (
    <div className="flex flex-col gap-2.5 rounded-[6px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[12.5px] leading-snug text-neutral-300">
        This {subject} is written for {writtenFor}. Your level is now {currentLevel}.
      </p>
      <Button type="button" variant="outline" onClick={onRerun} className={cn(OUTLINE_BTN, "h-10 shrink-0 px-3 text-[12.5px] lg:h-9")}>
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        Re-run as {currentLevel}
      </Button>
    </div>
  )
}

function RepoHeaderTitle({ a, onAsk, headingRef }: { a: Analysis; onAsk: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const lv = LEVELS.find((item) => item.id === a.level) ?? LEVELS[1]
  return (
    <div className="flex items-start gap-3.5">
      <RepoAvatar key={a.owner} owner={a.owner} size={52} className="rounded-[6px]" />
      <div className="min-w-0 flex-1">
        <h2 ref={headingRef} tabIndex={-1} className="text-[18px] font-semibold leading-tight tracking-normal outline-none [overflow-wrap:anywhere] sm:text-[22px]">
          <span className="text-neutral-400">{a.owner}/</span>
          <wbr />
          <span className="text-white">{a.repo}</span>
        </h2>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-neutral-400">
          <span>Written for</span>
          <ToneChip tone={lv.tone} icon={lv.icon}>{a.level}</ToneChip>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={onAsk} aria-label="Ask about this repo" className={cn(ACTION_BTN, "w-10 px-0 sm:w-auto sm:px-3 xl:hidden")}>
          <MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          <span className="hidden sm:inline">Ask</span>
        </button>
        <a href={a.url} target="_blank" rel="noopener noreferrer" aria-label="Open on GitHub (opens in a new tab)" className={cn(ACTION_BTN, "w-10 px-0 sm:w-auto sm:px-3")}>
          <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          <span className="hidden sm:inline">GitHub</span>
        </a>
      </div>
    </div>
  )
}

function RepoHeaderStats({ meta, pushed }: { meta: RepoMeta; pushed: string | null }) {
  const hasStats = typeof meta.stars === "number" || typeof meta.forks === "number" || typeof meta.openIssues === "number" || Boolean(pushed)
  if (!hasStats) return null
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {typeof meta.stars === "number" && <CountStat icon={Star} tone="amber" label="Stars" n={meta.stars} hint={`${grouped(meta.stars)} stars`} />}
      {typeof meta.forks === "number" && <CountStat icon={GitFork} tone="sky" label="Forks" n={meta.forks} hint={`${grouped(meta.forks)} forks`} />}
      {typeof meta.openIssues === "number" && <CountStat icon={CircleDot} tone="violet" label="Open issues" n={meta.openIssues} hint={`${grouped(meta.openIssues)} open issues`} />}
      {pushed && <Stat icon={Clock} tone="lime" label="Last push" value={pushed} hint={formatExactDate(meta.lastPushed)} />}
    </dl>
  )
}

function RepoHeaderChips({ meta }: { meta: RepoMeta }) {
  const topics = meta.topics ?? []
  const hasChips = Boolean(meta.primaryLanguage || meta.framework || meta.repositoryType || meta.license || topics.length)
  if (!hasChips) return null
  return (
    <ul aria-label="Repository details" className="flex flex-wrap gap-1.5">
      {meta.primaryLanguage && (
        <li>
          <span className={cn(CHIP, "border-white/10 bg-white/[0.04] text-neutral-100")}>
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: langColor(meta.primaryLanguage) }} />
            {meta.primaryLanguage}
          </span>
        </li>
      )}
      {meta.framework && <li><ToneChip tone="violet" icon={Layers}>{meta.framework}</ToneChip></li>}
      {meta.repositoryType && <li><ToneChip tone="sky" icon={Boxes}>{meta.repositoryType === "monorepo" ? "Monorepo" : "Single package"}</ToneChip></li>}
      {meta.license && <li><ToneChip tone="amber" icon={Scale}>{meta.license}</ToneChip></li>}
      {topics.slice(0, 6).map((topic) => <li key={topic}><span className={cn(CHIP, "border-white/10 text-neutral-300")}>{topic}</span></li>)}
      {topics.length > 6 && <li><span className={cn(CHIP, "border-white/10 text-neutral-300")}>+{topics.length - 6}</span></li>}
    </ul>
  )
}

function RepoHeader({ a, level, onRerun, onAsk, headingRef }: { a: Analysis; level: Level; onRerun: () => void; onAsk: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const pushed = timeAgo(a.meta.lastPushed)
  return (
    <header className="gl-rise relative overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#161b22] p-4 sm:p-6">
      <div className="relative space-y-5">
        <RepoHeaderTitle a={a} onAsk={onAsk} headingRef={headingRef} />
        <LevelStaleNotice visible={a.level !== level} subject="breakdown" writtenFor={a.level} currentLevel={level} onRerun={onRerun} />
        <RepoHeaderStats meta={a.meta} pushed={pushed} />
        <RepoHeaderChips meta={a.meta} />
      </div>
    </header>
  )
}

function JumpNav({ items }: { items: { id: string; label: string; icon: LucideIcon; tone: Tone }[] }) {
  return (
    <nav aria-label="Jump to a section" className="gl-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {items.map((i) => (
        <a
          key={i.id}
          href={`#${i.id}`}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[4px] border px-3.5 text-[12.5px] font-medium outline-none transition-colors hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/60 lg:h-9",
            TONES[i.tone].chip
          )}
        >
          <i.icon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />
          {i.label}
        </a>
      ))}
    </nav>
  )
}

function Overview({ r }: { r: AnalysisResult }) {
  return (
    <div id="gl-overview" className={cn("grid scroll-mt-24 grid-cols-1 gap-4 sm:gap-5", r.architecture && "md:grid-cols-2")}>
      <Panel title="What it does" icon={BookOpen} tone="sky">
        <p className={BODY_TEXT}>{withInlineCode(r.purpose)}</p>
      </Panel>
      {r.architecture && (
        <Panel title="How it fits together" icon={Boxes} tone="violet" delay={80}>
          <p className={BODY_TEXT}>{withInlineCode(r.architecture)}</p>
        </Panel>
      )}
    </div>
  )
}

// ── At a glance ──────────────────────────────────────────────────────────────

interface Signal {
  key: string
  icon: LucideIcon
  label: string
  on: boolean
  detail: string
  href: string | null
}

/** Does this repository tell a newcomer what to do? Each signal is read from the file tree. */
function signalsOf(f: Facts, repoUrl: string): Signal[] {
  const file = (path: string | null) => (path ? blobUrl(repoUrl, path) : null)
  const tools = f.tests.tools.length ? `, ${f.tests.tools.slice(0, 2).join(", ")}` : ""
  return [
    { key: "guide", icon: BookOpen, label: "Contributing guide", on: Boolean(f.docs.contributing), detail: f.docs.contributing ?? "Not found", href: file(f.docs.contributing) },
    { key: "pr", icon: GitPullRequest, label: "Pull request template", on: Boolean(f.docs.prTemplate), detail: f.docs.prTemplate ?? "Not found", href: file(f.docs.prTemplate) },
    { key: "issues", icon: CircleDot, label: "Issue templates", on: f.docs.issueTemplates > 0, detail: f.docs.issueTemplates > 0 ? `${f.docs.issueTemplates} templates` : "Not found", href: null },
    { key: "ci", icon: Play, label: "Automated checks", on: Boolean(f.ci.provider), detail: f.ci.provider ? `${f.ci.provider}${f.ci.workflows ? `, ${f.ci.workflows} workflows` : ""}` : "Not found", href: null },
    { key: "tests", icon: FlaskConical, label: "Tests", on: f.tests.files > 0, detail: f.tests.files > 0 ? `${plural(f.tests.files, "file")}${tools}` : "Not found", href: null },
    { key: "conduct", icon: ShieldCheck, label: "Code of conduct", on: Boolean(f.docs.conduct), detail: f.docs.conduct ?? "Not found", href: file(f.docs.conduct) },
  ]
}

function SignalTile({ s }: { s: Signal }) {
  const cls = "flex h-full items-center gap-3 rounded-[6px] border border-white/[0.08] bg-white/[0.02] p-2.5 outline-none"
  const body = (
    <>
      <span aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border", TONES[s.on ? "lime" : "amber"].icon)}>
        <s.icon className="h-4 w-4" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-medium text-neutral-100">{s.label}</span>
        <span className="block truncate font-mono text-[11.5px] text-neutral-400">{s.detail}</span>
      </span>
      {s.on ? <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#39d353]" strokeWidth={2.5} /> : <Minus aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2.5} />}
      <span className="sr-only">{s.on ? "Found" : "Not found"}</span>
    </>
  )
  return s.href ? (
    <a href={s.href} target="_blank" rel="noopener noreferrer" className={cn(cls, "transition-colors hover:border-white/20 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-white/50")}>
      {body}
      <span className="sr-only">(opens on GitHub in a new tab)</span>
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function Glance({ a }: { a: Analysis }) {
  const f = a.facts
  if (!f) return null
  const signals = signalsOf(f, a.url)
  const found = signals.filter((s) => s.on).length
  const verdict = found >= 5 ? "Welcoming to newcomers" : found >= 3 ? "Some guidance for newcomers" : "Light on guidance, so read the code first"
  return (
    <Panel
      title="Repo at a glance"
      icon={ScanSearch}
      tone="violet"
      aside={
        <span className="hidden text-[11.5px] text-neutral-400 sm:inline">
          {plural(f.files, "file")} · {plural(f.folders, "folder")}
        </span>
      }
    >
      <div className="space-y-5">
        <LanguageBar languages={f.languages} />
        <div className="flex items-center gap-3.5 rounded-[6px] border border-white/[0.08] bg-white/[0.02] p-3">
          <Ring value={found} max={signals.length} tone={found >= 5 ? "lime" : found >= 3 ? "sky" : "amber"} label={`${found} of ${signals.length} contribution signals found`} />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold tracking-normal text-white">{verdict}</p>
            <p className="text-[12px] text-neutral-400">
              {found} of {signals.length} contribution signals found in the tree
            </p>
          </div>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {signals.map((s) => (
            <li key={s.key} className="min-w-0">
              <SignalTile s={s} />
            </li>
          ))}
        </ul>
        {(f.manager || f.tooling.length > 0) && (
          <ul aria-label="Tooling" className="flex flex-wrap gap-1.5">
            {f.manager && (
              <li>
                <ToneChip tone="amber" icon={Package}>
                  {f.manager}
                </ToneChip>
              </li>
            )}
            {f.tooling.slice(0, 10).map((t) => (
              <li key={t}>
                <span className={cn(CHIP, "border-white/10 text-neutral-300")}>{t}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}

// ── Roadmap ──────────────────────────────────────────────────────────────────

function StepCard({
  step,
  index,
  open,
  done,
  onToggle,
  onMark,
  onFile,
}: {
  step: Step
  index: number
  open: boolean
  done: boolean
  onToggle: () => void
  onMark: () => void
  onFile: (path: string) => void
}) {
  const meta = STEP_META[step.id]
  const tone = PHASES[meta.phase].tone
  const t = TONES[tone]
  const panelId = useId()
  return (
    <li className={cn("rounded-[6px] border transition-colors duration-300", done ? "border-[#39d353]/20 bg-[#39d353]/[0.03]" : open ? cn(t.border, "bg-white/[0.02]") : "border-white/[0.08] bg-[#161b22]")}>
      <div className="flex items-start gap-3 p-3.5 sm:p-4">
        <button
          type="button"
          aria-pressed={done}
          aria-label={`Mark done: ${meta.title}`}
          onClick={onMark}
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border outline-none transition-[background-color,border-color,transform] duration-200 focus-visible:ring-2 focus-visible:ring-white/60 active:scale-90",
            done ? "border-[#39d353] bg-[#39d353] text-neutral-950" : cn(t.icon, "hover:bg-white/10")
          )}
        >
          {done ? <Check aria-hidden="true" className="gl-pop h-4 w-4" strokeWidth={3} /> : <span aria-hidden="true" className="font-mono text-[12px] font-semibold">{index}</span>}
        </button>
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className="flex min-h-9 min-w-0 flex-1 items-start gap-3 rounded-[6px] text-left outline-none focus-visible:ring-2 focus-visible:ring-white/50">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <meta.icon aria-hidden="true" className={cn("h-4 w-4 shrink-0", t.text)} strokeWidth={2.25} />
              <span className={cn("text-[13px] font-semibold tracking-normal", done ? "text-neutral-400 line-through decoration-white/25" : "text-white")}>{meta.title}</span>
              {step.generic && (
                <span title="Built from the repository's file tree, not written for this repository" className={cn(CHIP, "h-5 border-white/10 px-1.5 text-[11px] text-neutral-400")}>
                  From repo facts
                </span>
              )}
            </span>
            <span className={cn("mt-1 text-[13px] leading-relaxed text-neutral-400", !open && "line-clamp-2")}>{withInlineCode(step.summary)}</span>
          </span>
          <ChevronDown aria-hidden="true" className={cn("mt-1 h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-300", open && "rotate-180")} />
        </button>
      </div>

      <div id={panelId} className="gl-expand" data-open={open} inert={!open}>
        <div>
          <div className="space-y-3.5 px-3.5 pb-4 sm:px-4 sm:pl-[4.25rem]">
            {step.actions.length > 0 && (
              <ol className="space-y-2">
                {step.actions.map((x, i) => (
                  <li key={x} className="flex gap-2.5 text-[13.5px] leading-relaxed text-neutral-200">
                    <span aria-hidden="true" className={cn("mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border font-mono text-[11px] font-semibold", t.icon)}>
                      {i + 1}
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{withInlineCode(x)}</span>
                  </li>
                ))}
              </ol>
            )}
            <Commands commands={step.commands} />
            {step.files.length > 0 && <FileChips files={step.files} onFile={onFile} label={`Files for ${meta.title}`} />}
            {step.watchOut && (
              <Callout tone="amber" icon={TriangleAlert} label="Watch out">
                {withInlineCode(step.watchOut)}
              </Callout>
            )}
            {step.done && (
              <Callout tone="lime" icon={CheckCheck} label="Done when">
                {withInlineCode(step.done)}
              </Callout>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

function Roadmap({ a, onFile }: { a: Analysis; onFile: (path: string, why?: string) => void }) {
  const r = a.result
  const steps = r?.roadmap ?? []
  const [done, toggleDone] = useChecklist(`${a.owner}/${a.repo}`)
  const doneSet = useMemo(() => new Set(done), [done])
  const [open, setOpen] = useState<string[]>(() => {
    const first = steps.find((s) => !doneSet.has(s.id))
    return first ? [first.id] : []
  })
  const openSet = useMemo(() => new Set(open), [open])
  if (!r || steps.length === 0) return null
  const count = steps.filter((s) => doneSet.has(s.id)).length
  const allOpen = open.length >= steps.length
  const toggleOpen = (id: string) => setOpen((o) => (openSet.has(id) ? o.filter((x) => x !== id) : [...o, id]))

  // Finishing a step closes it and opens the next one that is still to do, so the page follows the reader.
  function mark(id: StepId) {
    const wasDone = doneSet.has(id)
    toggleDone(id)
    if (wasDone) return
    const after = steps.filter((s) => s.id !== id && !doneSet.has(s.id))
    const next = after.find((s) => STEP_ORDER.indexOf(s.id) > STEP_ORDER.indexOf(id)) ?? after[0]
    setOpen((o) => Array.from(new Set([...o.filter((x) => x !== id), ...(next ? [next.id] : [])])))
  }

  const blurb: Record<Level, string> = {
    Explorer: "Every step spelled out, in order. Tick each one off as you go.",
    Architect: "Only what is specific to this repo. Tick each step off as you go.",
    Veteran: "The non-obvious parts only. Tick each step off as you go.",
  }

  return (
    <section id="gl-roadmap" aria-labelledby="gl-roadmap-h" className="scroll-mt-24">
      <SectionHead
        id="gl-roadmap-h"
        eyebrow="Contribute"
        title="From zero to merged pull request"
        desc={blurb[a.level]}
        tone="lime"
        aside={
          <div className="flex items-center gap-3">
            <Ring value={count} max={steps.length} tone="lime" size={48} label={`${count} of ${steps.length} steps done`} />
            <button type="button" onClick={() => setOpen(allOpen ? [] : steps.map((s) => s.id))} className={cn(ACTION_BTN, "px-3")}>
              {allOpen ? <ChevronsDownUp aria-hidden="true" className="h-4 w-4" /> : <ChevronsUpDown aria-hidden="true" className="h-4 w-4" />}
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          </div>
        }
      />
      {r.roadmapSource !== "ai" && (
        <p className="mb-4 flex items-start gap-2 text-[12px] leading-relaxed text-neutral-400">
          <Lightbulb aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          {r.roadmapSource === "default"
            ? "The written roadmap wasn't usable this time, so these are standard steps built from the repository's files."
            : "Some steps are standard ones built from the repository's files, marked below."}
        </p>
      )}

      <div aria-hidden="true" className="mb-5 grid grid-cols-4 gap-1.5">
        {PHASES.map((p, pi) => {
          const inPhase = steps.filter((s) => STEP_META[s.id].phase === pi)
          const d = inPhase.filter((s) => doneSet.has(s.id)).length
          return (
            <div key={p.label}>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div className={cn("h-full rounded-full transition-[width] duration-500", TONES[p.tone].bar)} style={{ width: inPhase.length ? `${(d / inPhase.length) * 100}%` : 0 }} />
              </div>
              <p className={cn("mt-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider", TONES[p.tone].text)}>{p.label}</p>
            </div>
          )
        })}
      </div>

      <div className="space-y-6">
        {PHASES.map((p, pi) => {
          const inPhase = steps.filter((s) => STEP_META[s.id].phase === pi)
          if (inPhase.length === 0) return null
          return (
            <div key={p.label}>
              <p className="mb-2.5 flex items-center gap-2">
                <ToneChip tone={p.tone}>{p.label}</ToneChip>
                <span className="text-[11.5px] text-neutral-400">
                  {inPhase.filter((s) => doneSet.has(s.id)).length} of {inPhase.length} done
                </span>
              </p>
              <ol className="space-y-2.5">
                {inPhase.map((s) => (
                  <StepCard
                    key={s.id}
                    step={s}
                    index={STEP_ORDER.indexOf(s.id) + 1}
                    open={openSet.has(s.id)}
                    done={doneSet.has(s.id)}
                    onToggle={() => toggleOpen(s.id)}
                    onMark={() => mark(s.id)}
                    onFile={(path) => onFile(path)}
                  />
                ))}
              </ol>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ── Areas · files · stack ────────────────────────────────────────────────────

const CARD_BTN =
  "gl-spot group relative flex h-full w-full overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#161b22] p-4 text-left outline-none transition-[transform,border-color] duration-300 ease-out hover:-translate-y-0.5 hover:border-white/[0.18] focus-visible:ring-2 focus-visible:ring-white/50 active:translate-y-0 active:scale-[0.99] sm:p-5"

function AreaGrid({ areas, onOpen }: { areas: Area[]; onOpen: (a: Area) => void }) {
  if (areas.length === 0) return null
  return (
    <section id="gl-areas" aria-labelledby="gl-areas-h" className="scroll-mt-24">
      <SectionHead id="gl-areas-h" eyebrow="Explore" title="Where the code lives" desc="Tap an area for its key files, the traps to avoid and how to start there." tone="violet" />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {areas.map((ar, i) => {
          const m = AREA_META[ar.kind]
          return (
            <li key={ar.path} className="gl-rise" style={cssVars({ "--d": `${i * 45}ms` })}>
              <button type="button" onClick={() => onOpen(ar)} onPointerMove={trackPointer} className={cn(CARD_BTN, "flex-col")}>
                <span aria-hidden="true" className={cn("absolute inset-x-5 top-0 h-px opacity-70", TONES[m.tone].bar)} />
                <span className="relative z-10 flex items-start gap-3">
                  <span aria-hidden="true" className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border", GRAD[m.tone])}>
                    <m.icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold tracking-normal text-white">{ar.title}</span>
                    <span className="mt-0.5 block truncate font-mono text-[11.5px] text-neutral-400">{ar.path}/</span>
                  </span>
                  <ToneChip tone={m.tone}>{m.label}</ToneChip>
                </span>
                <span className="relative z-10 mt-3 line-clamp-3 text-[13px] leading-relaxed text-neutral-300">{ar.summary}</span>
                <span className="relative z-10 mt-4 flex items-center justify-between gap-2 text-[11.5px] text-neutral-400">
                  <span className="inline-flex items-center gap-1.5">
                    <FolderTree aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                    {plural(ar.files, "file")}
                    {ar.keyFiles.length > 0 && <span className="text-neutral-400">· {ar.keyFiles.length} to open first</span>}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-medium text-neutral-200 transition-colors group-hover:text-white">
                    Open
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" strokeWidth={2.25} />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function StartFiles({ files, repoUrl, onFile }: { files: AnalysisResult["startFiles"]; repoUrl: string; onFile: (path: string, why?: string) => void }) {
  return (
    <section id="gl-files" aria-labelledby="gl-files-h" className="scroll-mt-24">
      <SectionHead
        id="gl-files-h"
        eyebrow="Read first"
        title="Where to start reading"
        desc="The files that explain the rest. Each path is checked against the repository tree."
        tone="sky"
        aside={files.length > 0 ? <ToneChip tone="lime" icon={ShieldCheck} className="self-start sm:self-auto">Verified in repo</ToneChip> : undefined}
      />
      {files.length === 0 ? (
        <p className="rounded-[6px] border border-white/[0.08] bg-[#161b22] p-4 text-[13.5px] leading-relaxed text-neutral-400">
          No specific files could be verified from what was fetched. Ask in the chat and it will look closer.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {files.map((f) => (
            <li key={f.path} className="overflow-hidden rounded-[6px] border border-white/[0.08] bg-white/[0.02] transition-colors hover:border-white/20 sm:flex sm:items-stretch">
              <FileRow bare path={f.path} why={f.why} onOpen={() => onFile(f.path, f.why)} />
              <div className="flex items-center justify-end gap-1.5 border-t border-white/[0.06] px-3 py-2 sm:border-l sm:border-t-0">
                {/* Phones have no room for the Explain pill inside the row, so it sits here; the row button above is the accessible one. */}
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => onFile(f.path, f.why)} className="mr-auto inline-flex h-10 items-center gap-1.5 rounded-[6px] pr-2 text-[12px] font-medium text-neutral-200 sm:hidden">
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" strokeWidth={2.25} />
                  Explain this file
                </button>
                <CopyButton text={f.path} label={`Copy path ${f.path}`} />
                <a href={blobUrl(repoUrl, f.path)} target="_blank" rel="noopener noreferrer" aria-label={`View ${f.path} on GitHub (opens in a new tab)`} className={cn(ACTION_BTN, "w-10 px-0 lg:w-8")}>
                  <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                </a>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function TechGrid({ tech, onOpen }: { tech: TechItem[]; onOpen: (t: TechItem) => void }) {
  if (tech.length === 0) return null
  return (
    <section id="gl-stack" aria-labelledby="gl-stack-h" className="scroll-mt-24">
      <SectionHead id="gl-stack-h" eyebrow="Stack" title="What it is built with" desc="Tap an item to see how this repo uses it and which files to open." tone="amber" />
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {tech.map((t, i) => {
          const tone = toneFor(t.name)
          return (
            <li key={t.name} className="gl-rise" style={cssVars({ "--d": `${i * 40}ms` })}>
              <button type="button" onClick={() => onOpen(t)} onPointerMove={trackPointer} className={cn(CARD_BTN, "items-start gap-3 p-3.5 sm:p-4")}>
                <Monogram name={t.name} tone={tone} className="relative z-10" />
                <span className="relative z-10 min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[13px] font-semibold tracking-normal text-neutral-50">{t.name}</span>
                    {t.role && (
                      <ToneChip tone={tone} className="h-5 px-1.5 text-[11px]">
                        {t.role}
                      </ToneChip>
                    )}
                  </span>
                  {t.note && <span className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-neutral-400">{t.note}</span>}
                </span>
                <ChevronRight aria-hidden="true" className="relative z-10 mt-2.5 h-4 w-4 shrink-0 text-neutral-500 transition-[transform,color] duration-300 group-hover:translate-x-0.5 group-hover:text-neutral-100" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Shown when the model's JSON could not be parsed: the answer is still useful, so it is rendered as markdown. */
function RawAnswer({ text }: { text: string }) {
  return (
    <Panel title="Analysis" icon={BookOpen}>
      <p className="mb-3 text-[12px] text-neutral-400">The structured breakdown didn&apos;t come through, so this is the plain answer.</p>
      <Markdown>{text}</Markdown>
    </Panel>
  )
}

// ── The issue or pull request: what GitHub says, then the brief ───────────────

/** Green while there is something to do, violet once merged, rose once closed. */
function stateOf(f: IssueFacts): { label: string; tone: Tone; icon: LucideIcon } {
  const pull = f.kind === "pull"
  if (f.state === "merged") return { label: "Merged", tone: "violet", icon: GitMerge }
  if (f.state === "closed") return { label: "Closed", tone: "rose", icon: pull ? GitPullRequest : CircleDot }
  if (f.draft) return { label: "Draft", tone: "amber", icon: GitPullRequest }
  return { label: "Open", tone: "lime", icon: pull ? GitPullRequest : CircleDot }
}

const BRIEF_KIND: Record<IssueBrief["kind"], { label: string; tone: Tone; icon: LucideIcon }> = {
  bug: { label: "Bug", tone: "rose", icon: TriangleAlert },
  feature: { label: "Feature", tone: "lime", icon: Sparkles },
  docs: { label: "Docs", tone: "sky", icon: BookOpen },
  refactor: { label: "Refactor", tone: "violet", icon: Hammer },
  question: { label: "Question", tone: "amber", icon: MessageSquare },
  other: { label: "Other", tone: "sky", icon: CircleDot },
}

type Difficulty = NonNullable<IssueBrief["difficulty"]>
const DIFFICULTY: Record<Difficulty, { label: string; tone: Tone; bars: number }> = {
  easy: { label: "Easy", tone: "lime", bars: 1 },
  medium: { label: "Medium", tone: "amber", bars: 2 },
  hard: { label: "Hard", tone: "rose", bars: 3 },
}

function DifficultyChip({ value }: { value: Difficulty }) {
  const d = DIFFICULTY[value]
  return (
    <span className={cn(CHIP, TONES[d.tone].chip)}>
      <span aria-hidden="true" className="flex h-3 items-end gap-px">
        {[1, 2, 3].map((n) => (
          <i key={n} className={cn("block w-[3px] rounded-[1px]", n <= d.bars ? TONES[d.tone].bar : "bg-white/25")} style={{ height: 4 + n * 3 }} />
        ))}
      </span>
      {d.label}
    </span>
  )
}

function getIssueHeaderBits(facts: IssueFacts): { icon: LucideIcon; text: string }[] {
  const opened = timeAgo(facts.createdAt)
  const bits: { icon: LucideIcon; text: string }[] = []
  if (facts.author || opened) bits.push({ icon: Clock, text: `Opened${opened ? ` ${opened}` : ""}${facts.author ? ` by ${facts.author}` : ""}` })
  bits.push({ icon: MessageSquare, text: facts.comments > 0 ? plural(facts.comments, "comment") : "No comments yet" })
  if (facts.assignees.length || (facts.kind === "issue" && facts.state === "open")) {
    bits.push({ icon: User, text: facts.assignees.length ? `Assigned to ${facts.assignees.join(", ")}` : "Nobody assigned" })
  }
  if (facts.locked) bits.push({ icon: TriangleAlert, text: "Conversation locked" })
  return bits
}

function IssueHeaderTop({ a, issue, noun, onAsk, headingRef }: { a: Analysis; issue: IssueState; noun: string; onAsk: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const facts = issue.facts
  return (
    <div className="flex items-start gap-3.5">
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2 text-[12.5px]">
          <RepoAvatar key={a.owner} owner={a.owner} size={22} className="rounded-[4px]" />
          <span className="min-w-0 truncate font-mono text-neutral-200"><span className="text-neutral-400">{a.owner}/</span>{a.repo}</span>
          <span className="shrink-0 font-mono text-neutral-300">#{facts.number}</span>
        </p>
        <h2 ref={headingRef} tabIndex={-1} className="mt-2.5 text-[18px] font-semibold leading-tight tracking-normal text-white outline-none [overflow-wrap:anywhere] sm:text-[22px]">{facts.title}</h2>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" onClick={onAsk} aria-label={`Ask about this ${noun}`} className={cn(ACTION_BTN, "w-10 px-0 sm:w-auto sm:px-3 xl:hidden")}>
          <MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          <span className="hidden sm:inline">Ask</span>
        </button>
        <a href={issueUrl(a)} target="_blank" rel="noopener noreferrer" aria-label="Open on GitHub (opens in a new tab)" className={cn(ACTION_BTN, "w-10 px-0 sm:w-auto sm:px-3")}>
          <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          <span className="hidden sm:inline">GitHub</span>
        </a>
      </div>
    </div>
  )
}

function IssueHeaderBadges({ issue, status }: { issue: IssueState; status: ReturnType<typeof stateOf> }) {
  const kind = issue.brief ? BRIEF_KIND[issue.brief.kind] : null
  return (
    <ul aria-label={`About this ${issue.facts.kind === "pull" ? "pull request" : "issue"}`} className="flex flex-wrap items-center gap-1.5">
      <li><ToneChip tone={status.tone} icon={status.icon}>{status.label}</ToneChip></li>
      {kind && <li><ToneChip tone={kind.tone} icon={kind.icon}>{kind.label}</ToneChip></li>}
      {issue.brief?.difficulty && <li><DifficultyChip value={issue.brief.difficulty} /></li>}
    </ul>
  )
}

function IssueHeaderFacts({ bits, writtenLevel }: { bits: { icon: LucideIcon; text: string }[]; writtenLevel: Level }) {
  const lv = LEVELS.find((item) => item.id === writtenLevel) ?? LEVELS[1]
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-neutral-300">
      {bits.map((bit) => (
        <li key={bit.text} className="flex min-w-0 items-center gap-1.5">
          <bit.icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-500" strokeWidth={2} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{bit.text}</span>
        </li>
      ))}
      <li className="flex items-center gap-1.5 text-neutral-400">Written for <ToneChip tone={lv.tone} icon={lv.icon}>{writtenLevel}</ToneChip></li>
    </ul>
  )
}

function IssueHeaderLabels({ labels }: { labels: IssueFacts["labels"] }) {
  if (labels.length === 0) return null
  return (
    <ul aria-label="Labels" className="flex flex-wrap gap-1.5">
      {labels.map((label) => (
        <li key={label.name} className="min-w-0 max-w-full">
          <span className={cn(CHIP, "max-w-full border-white/10 bg-white/[0.03] text-neutral-200")}>
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: label.color ? `#${label.color}` : "#6b7280" }} />
            <span className="min-w-0 truncate">{label.name}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function IssueHeaderChanges({ changes }: { changes: IssueFacts["changes"] }) {
  if (!changes) return null
  return (
    <dl className="grid grid-cols-3 gap-2">
      <Stat icon={FileCode2} tone="sky" label="Files" value={compact(changes.files)} hint={`${grouped(changes.files)} files changed`} />
      <Stat icon={Plus} tone="lime" label="Added" value={compact(changes.additions)} hint={`${grouped(changes.additions)} lines added`} />
      <Stat icon={Minus} tone="rose" label="Removed" value={compact(changes.deletions)} hint={`${grouped(changes.deletions)} lines removed`} />
    </dl>
  )
}

function IssueHeader({ a, issue, level, onRerun, onAsk, headingRef, showStale }: { a: Analysis; issue: IssueState; level: Level; onRerun: () => void; onAsk: () => void; headingRef: RefObject<HTMLHeadingElement | null>; showStale: boolean }) {
  const facts = issue.facts
  const noun = facts.kind === "pull" ? "pull request" : "issue"
  const status = stateOf(facts)
  const bits = getIssueHeaderBits(facts)
  return (
    <header id="gl-issue" className="gl-rise relative scroll-mt-20 overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#161b22] p-4 sm:p-6">
      <div className="relative space-y-4">
        <IssueHeaderTop a={a} issue={issue} noun={noun} onAsk={onAsk} headingRef={headingRef} />
        <IssueHeaderBadges issue={issue} status={status} />
        <IssueHeaderFacts bits={bits} writtenLevel={a.level} />
        <IssueHeaderLabels labels={facts.labels} />
        <IssueHeaderChanges changes={facts.changes} />
        <LevelStaleNotice visible={showStale && a.level !== level} subject="brief" writtenFor={a.level} currentLevel={level} onRerun={onRerun} />
      </div>
    </header>
  )
}

/** One short fact in a tinted box: what happens today, what should happen. */
function BriefFact({ tone, label, children }: { tone: Tone; label: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-[6px] border p-3", TONES[tone].icon, "text-neutral-100")}>
      <dt className={cn("font-mono text-[11px] font-semibold uppercase tracking-[0.12em]", TONES[tone].text)}>{label}</dt>
      <dd className="mt-1 text-[13px] leading-relaxed [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

const PR_STATE: Record<"open" | "merged" | "closed", { label: string; tone: Tone; icon: LucideIcon }> = {
  open: { label: "Open", tone: "lime", icon: GitPullRequest },
  merged: { label: "Merged", tone: "violet", icon: GitMerge },
  closed: { label: "Closed", tone: "rose", icon: GitPullRequest },
}

function IssueBriefSummaryPanel({ brief, isPull }: { brief: IssueBrief; isPull: boolean }) {
  return (
    <Panel title="In short" icon={BookOpen} tone="sky">
      <p className={BODY_TEXT}>{withInlineCode(brief.summary)}</p>
      {(brief.problem || brief.expected) && (
        <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {brief.problem && <BriefFact tone="rose" label={isPull ? "Why" : "Today"}>{withInlineCode(brief.problem)}</BriefFact>}
          {brief.expected && <BriefFact tone="lime" label={isPull ? "After the merge" : "Expected"}>{withInlineCode(brief.expected)}</BriefFact>}
        </dl>
      )}
      {brief.difficulty && (
        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] leading-relaxed text-neutral-300">
          <DifficultyChip value={brief.difficulty} />
          {brief.difficultyWhy && <span className="min-w-0 [overflow-wrap:anywhere]">{withInlineCode(brief.difficultyWhy)}</span>}
        </p>
      )}
    </Panel>
  )
}

function IssueBriefFilesPanel({ brief, isPull, onFile }: { brief: IssueBrief; isPull: boolean; onFile: (path: string, why?: string) => void }) {
  if (brief.where.length === 0) return null
  return (
    <Panel title={isPull ? "Changed files" : "Where to look"} icon={FileSearch} tone="violet" delay={60}>
      <ul className="space-y-2">
        {brief.where.map((where, index) => (
          <li key={where.path}><FileRow path={where.path} why={where.why} tone={TONE_CYCLE[index % TONE_CYCLE.length]} onOpen={() => onFile(where.path, where.why)} /></li>
        ))}
      </ul>
    </Panel>
  )
}

function IssueBriefPlanPanel({ brief, isPull }: { brief: IssueBrief; isPull: boolean }) {
  if (brief.plan.length === 0) return null
  return (
    <Panel title={isPull ? "How to review it" : "How to approach it"} icon={Route} tone="lime" delay={120}>
      <NumberedTips tips={brief.plan} tone="lime" />
    </Panel>
  )
}

function IssueBriefCallouts({ brief }: { brief: IssueBrief }) {
  const callouts: { tone: Tone; icon: LucideIcon; label: string; content: string }[] = [
    brief.watchOut ? { tone: "amber", icon: TriangleAlert, label: "Watch out", content: brief.watchOut } : null,
    brief.doneWhen ? { tone: "lime", icon: CheckCheck, label: "Done when", content: brief.doneWhen } : null,
    brief.askFirst ? { tone: "sky", icon: MessageSquare, label: "Ask first", content: brief.askFirst } : null,
  ].filter((item): item is { tone: Tone; icon: LucideIcon; label: string; content: string } => item !== null)
  if (callouts.length === 0) return null
  return (
    <div className="space-y-2.5">
      {callouts.map((item) => <Callout key={item.label} tone={item.tone} icon={item.icon} label={item.label}>{withInlineCode(item.content)}</Callout>)}
    </div>
  )
}

function PullRequestMention({ repoUrl, pull }: { repoUrl: string; pull: IssueFacts["prs"][number] }) {
  const status = PR_STATE[pull.state]
  return (
    <li>
      <a href={`${repoUrl}/pull/${pull.number}`} target="_blank" rel="noopener noreferrer" className="group flex min-w-0 items-center gap-3 rounded-[6px] border border-white/[0.08] bg-white/[0.02] p-3 outline-none transition-colors hover:border-white/20 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-white/50">
        <ToneChip tone={status.tone} icon={status.icon}>{status.label}</ToneChip>
        <span className="min-w-0 flex-1 truncate text-[13px] text-neutral-100"><span className="font-mono text-neutral-400">#{pull.number}</span> {pull.title}</span>
        <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-500 transition-colors group-hover:text-neutral-100" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </li>
  )
}

function IssueBriefPullRequestsPanel({ repoUrl, facts }: { repoUrl: string; facts: IssueFacts }) {
  if (facts.prs.length === 0) return null
  return (
    <Panel title="Pull requests that mention it" icon={GitPullRequest} tone="violet" delay={180}>
      <ul className="space-y-2">{facts.prs.map((pull) => <PullRequestMention key={pull.number} repoUrl={repoUrl} pull={pull} />)}</ul>
    </Panel>
  )
}

function IssueBriefView({ a, issue, onFile }: { a: Analysis; issue: IssueState; onFile: (path: string, why?: string) => void }) {
  const brief = issue.brief
  if (!brief) return <RawAnswer text={issue.raw} />
  const isPull = issue.facts.kind === "pull"
  return (
    <>
      <IssueBriefSummaryPanel brief={brief} isPull={isPull} />
      <IssueBriefFilesPanel brief={brief} isPull={isPull} onFile={onFile} />
      <IssueBriefPlanPanel brief={brief} isPull={isPull} />
      <IssueBriefCallouts brief={brief} />
      <IssueBriefPullRequestsPanel repoUrl={a.url} facts={issue.facts} />
    </>
  )
}

/** After a brief: the way into the whole repository, and the way back to Hunt. */
function WholeRepoCta({ repo, noun, onWhole }: { repo: string; noun: string; onWhole: () => void }) {
  return (
    <Reveal>
      <aside className="gl-gborder relative overflow-hidden rounded-[6px] p-5 sm:p-7" style={cssVars({ "--gb-fill": "#161b22", "--gb-a": 0.55 })} aria-labelledby="gl-whole">
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Caption as="span" className="flex items-center gap-2 text-sky-300">
              <Compass aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />
              Your next step
            </Caption>
            <h2 id="gl-whole" className="mt-2.5 text-balance text-[17px] font-semibold leading-tight tracking-normal text-white sm:text-[20px]">
              Want the whole repository too?
            </h2>
            <p className="mt-2 max-w-lg text-[13.5px] leading-relaxed text-neutral-300">
              The overview, the files to open first and the nine-step roadmap for {repo}. The {noun} above stays on top.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <Button type="button" onClick={onWhole} className={cn(ANALYZE_BTN, "h-12 w-full px-5 text-[13.5px] sm:w-auto")}>
              Read the whole repository
              <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
            </Button>
            <Button asChild variant="outline" className={cn(OUTLINE_BTN, "w-full sm:w-auto")}>
              {/* A new tab, so this page is still here when you come back. */}
              <a href="/hunt" target="_blank" rel="noopener noreferrer">
                Find another issue
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Button>
          </div>
        </div>
      </aside>
    </Reveal>
  )
}

function IssueSection({
  a,
  issue,
  level,
  onRerun,
  onAsk,
  headingRef,
  onFile,
  onWhole,
}: {
  a: Analysis
  issue: IssueState
  level: Level
  onRerun: () => void
  onAsk: () => void
  headingRef: RefObject<HTMLHeadingElement | null>
  onFile: (path: string, why?: string) => void
  /** Given only while the repository has not been read: it adds the "read the whole repository" step. */
  onWhole?: () => void
}) {
  return (
    <>
      <IssueHeader a={a} issue={issue} level={level} onRerun={onRerun} onAsk={onAsk} headingRef={headingRef} showStale={Boolean(onWhole)} />
      <IssueBriefView a={a} issue={issue} onFile={onFile} />
      {onWhole && <WholeRepoCta repo={`${a.owner}/${a.repo}`} noun={issue.facts.kind === "pull" ? "pull request" : "issue"} onWhole={onWhole} />}
    </>
  )
}

/** What a reader of an issue (or a pull request) most likely wants to ask next. */
function issueSuggestions(f: IssueFacts, firstFile?: string): { icon: LucideIcon; tone: Tone; q: string }[] {
  return f.kind === "pull"
    ? [
        { icon: GitPullRequest, tone: "sky", q: `What does #${f.number} change, in plain words?` },
        { icon: ScanSearch, tone: "violet", q: "What should I check when reviewing it?" },
        { icon: TriangleAlert, tone: "amber", q: "Is anything in this change risky?" },
      ]
    : [
        { icon: Play, tone: "sky", q: `Where do I start on #${f.number}?` },
        { icon: Compass, tone: "violet", q: firstFile ? `What should I look for in ${firstFile}?` : "Which file would I change first?" },
        { icon: FlaskConical, tone: "lime", q: "How do I test my fix before opening a pull request?" },
      ]
}

// ── Detail sheet: one tap on an area, a technology or a file ─────────────────

const diveCache = new Map<string, FileDive>()

function NumberedTips({ tips, tone }: { tips: string[]; tone: Tone }) {
  return (
    <ol className="space-y-2">
      {tips.map((tip, i) => (
        <li key={tip} className="flex gap-3 rounded-[6px] border border-white/[0.08] bg-white/[0.02] p-3 text-[13px] leading-relaxed text-neutral-200">
          <span aria-hidden="true" className={cn("mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border font-mono text-[11px] font-semibold", TONES[tone].icon)}>
            {i + 1}
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{withInlineCode(tip)}</span>
        </li>
      ))}
    </ol>
  )
}

const SHEET_ACTION = cn(ACTION_BTN, "h-11 w-full grow basis-[13rem] justify-center whitespace-nowrap text-[12.5px] lg:h-10")

function AreaDetail({ a, area, onFile, onAsk }: { a: Analysis; area: Area; onFile: (path: string, why: string) => void; onAsk: (q: string) => void }) {
  const m = AREA_META[area.kind]
  return (
    <div className="space-y-6">
      <p className="text-[13px] leading-relaxed text-neutral-100">{withInlineCode(area.summary)}</p>
      <div className="flex flex-wrap gap-1.5">
        <ToneChip tone={m.tone} icon={m.icon}>
          {m.label}
        </ToneChip>
        <ToneChip tone="sky" icon={FolderTree}>
          {plural(area.files, "file")}
        </ToneChip>
      </div>
      {area.keyFiles.length > 0 && (
        <section>
          <Caption as="h3">Open these first</Caption>
          <ul className="mt-2.5 space-y-2">
            {area.keyFiles.map((f) => (
              <li key={f.path}>
                <FileRow path={f.path} why={f.why} tone={m.tone} onOpen={() => onFile(f.path, f.why)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {area.tips.length > 0 && (
        <section>
          <Caption as="h3">Before you change anything</Caption>
          <div className="mt-2.5">
            <NumberedTips tips={area.tips} tone={m.tone} />
          </div>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={treeUrl(a.url, area.path)} target="_blank" rel="noopener noreferrer" className={SHEET_ACTION}>
          <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          Open folder on GitHub
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <button type="button" onClick={() => onAsk(`How do I make my first change in ${area.path}/?`)} className={SHEET_ACTION}>
          <MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          Ask about this area
        </button>
      </div>
    </div>
  )
}

function TechDetail({ tech, onFile, onAsk }: { tech: TechItem; onFile: (path: string, why: string) => void; onAsk: (q: string) => void }) {
  const tone = toneFor(tech.name)
  return (
    <div className="space-y-6">
      {tech.note ? (
        <p className="text-[13px] leading-relaxed text-neutral-100">{withInlineCode(tech.note)}</p>
      ) : (
        <p className="text-[13.5px] leading-relaxed text-neutral-400">No note was written about how this repository uses {tech.name}.</p>
      )}
      {tech.role && (
        <div className="flex flex-wrap gap-1.5">
          <ToneChip tone={tone}>{tech.role}</ToneChip>
        </div>
      )}
      {tech.files.length > 0 && (
        <section>
          <Caption as="h3">Where it is set up</Caption>
          <ul className="mt-2.5 space-y-2">
            {tech.files.map((p) => (
              <li key={p}>
                <FileRow path={p} tone={tone} onOpen={() => onFile(p, tech.note)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" onClick={() => onAsk(`How is ${tech.name} used here, and what should I know before changing it?`)} className={SHEET_ACTION}>
        <MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
        Ask about {tech.name}
      </button>
    </div>
  )
}

function FileDetailError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-[6px] border border-rose-500/25 bg-rose-500/[0.06] p-4">
      <p className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-rose-100">
        <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        {error}
      </p>
      <button type="button" onClick={onRetry} className={cn(ACTION_BTN, "mt-3 px-3")}>
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        Try again
      </button>
    </div>
  )
}

function FileDetailLoading({ path }: { path: string }) {
  return (
    <div className="space-y-5">
      <p role="status" className="flex items-center gap-2.5 text-[13px] text-neutral-300">
        <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/15 border-t-white motion-reduce:[animation-duration:3s]" />
        Reading <span className="min-w-0 truncate font-mono text-[12px] text-neutral-100">{path}</span>
      </p>
      <div aria-hidden="true" className="space-y-2.5">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-[94%]" />
        <Skeleton className="h-4 w-[70%]" />
        <Skeleton className="mt-5 h-16 w-full rounded-[6px]" />
        <Skeleton className="h-16 w-full rounded-[6px]" />
      </div>
    </div>
  )
}

function FileDiveParts({ parts }: { parts: FileDive["parts"] }) {
  if (parts.length === 0) return null
  return (
    <section>
      <Caption as="h3">What is inside</Caption>
      <ul className="mt-2.5 divide-y divide-white/[0.06] rounded-[6px] border border-white/[0.08] bg-white/[0.02]">
        {parts.map((part) => (
          <li key={part.name} className="px-3 py-2.5">
            <code className="font-mono text-[12px] font-semibold text-violet-200 [overflow-wrap:anywhere]">{part.name}</code>
            {part.what && <p className="mt-0.5 text-[12.5px] leading-relaxed text-neutral-300">{withInlineCode(part.what)}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function FileDiveContent({ a, path, dive, onAsk }: { a: Analysis; path: string; dive: FileDive; onAsk: (q: string) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[13px] leading-relaxed text-neutral-100">{withInlineCode(dive.summary)}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {dive.lines > 0 && <ToneChip tone="sky" icon={FileCode2}>{grouped(dive.lines)} lines</ToneChip>}
          {dive.truncated && <ToneChip tone="amber" icon={TriangleAlert}>Only the start was read</ToneChip>}
        </div>
      </div>
      <FileDiveParts parts={dive.parts} />
      {dive.change.length > 0 && (
        <section>
          <Caption as="h3">Changing it safely</Caption>
          <div className="mt-2.5"><NumberedTips tips={dive.change} tone="sky" /></div>
        </section>
      )}
      {dive.watchOut && <Callout tone="amber" icon={TriangleAlert} label="Watch out">{withInlineCode(dive.watchOut)}</Callout>}
      {dive.tryIt && (
        <section>
          <Caption as="h3">Try it</Caption>
          <Commands commands={[dive.tryIt]} className="mt-2.5" />
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={blobUrl(a.url, path)} target="_blank" rel="noopener noreferrer" className={SHEET_ACTION}>
          <ExternalLink aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          View on GitHub
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <button type="button" onClick={() => onAsk(`What should I know before changing ${path}?`)} className={SHEET_ACTION}>
          <MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          Ask about this file
        </button>
      </div>
    </div>
  )
}

function FileDetailBody({ a, path, dive, error, onRetry, onAsk }: { a: Analysis; path: string; dive: FileDive | null; error: string; onRetry: () => void; onAsk: (q: string) => void }) {
  if (error) return <FileDetailError error={error} onRetry={onRetry} />
  if (!dive) return <FileDetailLoading path={path} />
  return <FileDiveContent a={a} path={path} dive={dive} onAsk={onAsk} />
}

function FileDetail({ a, level, path, why, onAsk }: { a: Analysis; level: Level; path: string; why: string; onAsk: (q: string) => void }) {
  const key = `${a.url}|${level}|${path}`
  const [state, setState] = useState<{ key: string; dive: FileDive | null; error: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const cached = diveCache.get(key) ?? null
  const current = state && state.key === key ? state : null
  const dive = cached ?? current?.dive ?? null
  const error = cached ? "" : (current?.error ?? "")

  useEffect(() => {
    if (diveCache.has(key)) return
    const controller = new AbortController()
    void fetch("/api/gitlense/dive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        repoUrl: a.url,
        path,
        expertiseLevel: level,
        context: [a.issue ? `Issue #${a.issue.facts.number}: ${a.issue.facts.title}.` : "", a.result?.purpose, a.result?.architecture, why].filter(Boolean).join(" ").slice(0, 2400),
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw await readError(res)
        return parseDive(await res.json())
      })
      .then((parsed) => {
        if (controller.signal.aborted) return
        if (!parsed) throw new Error("Couldn't read the explanation. Try again.")
        diveCache.set(key, parsed)
        window.dispatchEvent(new CustomEvent("usage:updated"))
        setState({ key, dive: parsed, error: "" })
      })
      .catch((err) => {
        if (!controller.signal.aborted && !isAbort(err)) {
          setState({ key, dive: null, error: describeError(err, "Couldn't explain this file. Try again.") })
        }
      })
    return () => controller.abort()
  }, [a.url, a.result, a.issue, key, level, path, why, attempt])

  const retry = () => {
    setState(null)
    setAttempt((value) => value + 1)
  }

  return <FileDetailBody a={a} path={path} dive={dive} error={error} onRetry={retry} onAsk={onAsk} />
}

type DetailHeading = { icon: ReactNode; title: string; sub: string; tone: Tone } | null

function getDetailHeading(detail: Detail | null): DetailHeading {
  if (!detail) return null
  switch (detail.kind) {
    case "area": {
      const meta = AREA_META[detail.area.kind]
      return { icon: <ToneIcon icon={meta.icon} tone={meta.tone} className="h-11 w-11" />, title: detail.area.title, sub: `${detail.area.path}/`, tone: meta.tone }
    }
    case "tech": {
      const tone = toneFor(detail.tech.name)
      return { icon: <Monogram name={detail.tech.name} tone={tone} className="h-11 w-11" />, title: detail.tech.name, sub: detail.tech.role || "Technology", tone }
    }
    case "file": {
      const { dir, file } = splitPath(detail.path)
      return { icon: <ToneIcon icon={FileCode2} tone="sky" className="h-11 w-11" />, title: file, sub: dir ? dir.replace(/\/$/, "") : "Repository root", tone: "sky" }
    }
  }
}

function DetailBackButton({ back, onChange }: { back: Detail | null; onChange: (detail: Detail | null) => void }) {
  if (!back) return null
  return (
    <button type="button" onClick={() => onChange(back)} aria-label="Back" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-white/10 text-neutral-300 outline-none transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50">
      <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
    </button>
  )
}

function DetailSheetHandle({ wide }: { wide: boolean }) {
  if (wide) return null
  return <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />
}

function DetailBody({ a, detail, level, onFile, onAsk }: { a: Analysis; detail: Detail | null; level: Level; onFile: (path: string, why: string) => void; onAsk: (q: string) => void }) {
  if (!detail) return null
  switch (detail.kind) {
    case "area": return <AreaDetail a={a} area={detail.area} onFile={onFile} onAsk={onAsk} />
    case "tech": return <TechDetail tech={detail.tech} onFile={onFile} onAsk={onAsk} />
    case "file": return <FileDetail key={detail.path} a={a} level={level} path={detail.path} why={detail.why} onAsk={onAsk} />
  }
}

function DetailSheet({ a, detail, level, onChange, onAsk }: { a: Analysis; detail: Detail | null; level: Level; onChange: (d: Detail | null) => void; onAsk: (q: string) => void }) {
  const wide = useMedia("(min-width: 768px)")
  const opener = useRef<HTMLElement | null>(null)
  const [shown, setShown] = useState<Detail | null>(detail)
  if (detail && detail !== shown) setShown(detail)

  const openFile = (path: string, why: string) => onChange({ kind: "file", path, why, back: shown && shown.kind !== "file" ? shown : null })
  const heading = getDetailHeading(shown)
  const back = shown?.kind === "file" ? shown.back : null

  return (
    <Sheet open={detail !== null} onOpenChange={(open) => !open && onChange(null)}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        showCloseButton={false}
        onOpenAutoFocus={() => {
          opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          const element = opener.current
          if (element && element.isConnected) {
            event.preventDefault()
            element.focus()
          }
        }}
        className={cn("gl-sheet gap-0 border-white/10 bg-[#161b22] p-0 text-neutral-200", wide ? "w-full sm:max-w-[540px]" : "max-h-[90dvh] rounded-t-[6px] border-x-0")}
      >
        <DetailSheetHandle wide={wide} />
        <SheetHeader className="relative gap-0 overflow-hidden border-b border-white/[0.07] p-4 sm:p-5">
          <div className="relative flex items-center gap-3">
            <DetailBackButton back={back} onChange={onChange} />
            {heading?.icon}
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate text-[13px] font-semibold tracking-normal text-white">{heading?.title ?? "Details"}</SheetTitle>
              <SheetDescription className="mt-0.5 truncate font-mono text-[11.5px] text-neutral-400">{heading?.sub ?? ""}</SheetDescription>
            </div>
            <SheetClose asChild>
              <button type="button" aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-white/10 text-neutral-300 outline-none transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50">
                <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              </button>
            </SheetClose>
          </div>
        </SheetHeader>
        <div className="gl-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-10 sm:p-5 sm:pb-10">
          <DetailBody a={a} detail={shown} level={level} onFile={openFile} onAsk={onAsk} />
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Chat: one question, one complete answer
// ────────────────────────────────────────────────────────────────────────────

function CodeBlock({ children }: { children: ReactNode }) {
  const text = nodeText(children).replace(/\n$/, "")
  return (
    <div className="group/code relative my-3">
      <pre className="gl-scroll overflow-x-auto rounded-[6px] border border-white/[0.08] bg-[#0d1117] p-3 pr-12 font-mono text-[12px] leading-relaxed text-neutral-100 [&_code]:border-0 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[inherit]">
        {children}
      </pre>
      <CopyButton text={text} label="Copy code" className="absolute right-1.5 top-1.5 h-8 w-8 border-white/10 bg-[#161b22] lg:h-8" />
    </div>
  )
}

const MD_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-3 list-disc space-y-1.5 pl-5 marker:text-neutral-500 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1.5 pl-5 marker:text-neutral-400 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  h1: ({ children }) => <h4 className="mb-2 mt-4 text-[13px] font-semibold text-white first:mt-0">{children}</h4>,
  h2: ({ children }) => <h4 className="mb-2 mt-4 text-[13px] font-semibold text-white first:mt-0">{children}</h4>,
  h3: ({ children }) => <h5 className="mb-1.5 mt-3 text-[13.5px] font-semibold text-white first:mt-0">{children}</h5>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-neutral-50 underline decoration-white/35 underline-offset-2 transition-colors hover:decoration-white">
      {children}
    </a>
  ),
  code: ({ className, children }) => <code className={cn("rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.88em] text-neutral-100", className)}>{children}</code>,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  blockquote: ({ children }) => <blockquote className="mb-3 border-l-2 border-white/15 pl-3 text-neutral-300 last:mb-0">{children}</blockquote>,
  hr: () => <hr className="my-4 border-white/10" />,
  // A model can emit remote images; they would be fetched from third-party hosts, so they are never rendered.
  img: () => null,
}

function Markdown({ children }: { children: string }) {
  return (
    <div className="text-[13.5px] leading-[1.7] text-neutral-200 [overflow-wrap:anywhere]">
      <ReactMarkdown components={MD_COMPONENTS}>{children}</ReactMarkdown>
    </div>
  )
}

function AssistantMark() {
  return (
    <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#39d353]/25 bg-[#39d353]/[0.07]">
      <GitLenseMark className="h-4 w-4" />
    </span>
  )
}

const THINK_STEPS = ["Reading the analysis", "Finding the right files", "Writing a short answer"]

function Thinking() {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const id = window.setInterval(() => setSecs(Math.floor((performance.now() - start) / 1000)), 1000)
    return () => window.clearInterval(id)
  }, [])
  const text = secs >= 10 ? `Still working, ${secs}s` : THINK_STEPS[Math.min(THINK_STEPS.length - 1, Math.floor(secs / 3))]
  return (
    <div className="gl-fade flex items-center gap-3">
      <AssistantMark />
      <span className="sr-only">GitLense is replying</span>
      <span aria-hidden="true" className="flex items-center gap-2.5 text-[12.5px] text-neutral-300">
        <span className="flex items-center gap-1">
          <i className="gl-dot block h-1.5 w-1.5 rounded-full bg-sky-300" />
          <i className="gl-dot block h-1.5 w-1.5 rounded-full bg-violet-300" />
          <i className="gl-dot block h-1.5 w-1.5 rounded-full bg-[#39d353]" />
        </span>
        <span key={text} className="gl-ph">
          {text}
        </span>
      </span>
    </div>
  )
}

/** Types a short line out word by word. Screen readers get the whole line at once, and reduced motion skips the effect. */
function TypedLine({ text, animate, className }: { text: string; animate: boolean; className?: string }) {
  const tokens = useMemo(() => text.split(/(\s+)/), [text])
  const [n, setN] = useState(() => (animate && !prefersReducedMotion() ? 0 : tokens.length))
  const finished = n >= tokens.length
  useEffect(() => {
    if (finished) return
    const id = window.setInterval(() => setN((v) => v + 2), 36)
    return () => window.clearInterval(id)
  }, [finished])
  return (
    <p className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className={finished ? undefined : "gl-caret"}>
        {finished ? withInlineCode(text) : tokens.slice(0, n).join("").replace(/`/g, "")}
      </span>
    </p>
  )
}

/** The structured answer: the direct answer first, then only the parts that help act on it. */
function AnswerView({ answer, fresh, onSend, onFile }: { answer: Answer; fresh: boolean; onSend: (q: string) => void; onFile: (path: string, why: string) => void }) {
  const blocks: { key: string; node: ReactNode }[] = []
  if (answer.steps.length > 0) {
    blocks.push({
      key: "steps",
      node: (
        <ol className="space-y-2">
          {answer.steps.map((s, i) => (
            <li key={s} className="flex gap-2.5 text-[13px] leading-relaxed text-neutral-200">
              <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-sky-400/30 bg-sky-400/15 font-mono text-[11px] font-semibold text-sky-200">
                {i + 1}
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{withInlineCode(s)}</span>
            </li>
          ))}
        </ol>
      ),
    })
  }
  if (answer.points.length > 0) {
    blocks.push({
      key: "points",
      node: (
        <ul className="space-y-1.5">
          {answer.points.map((p, i) => (
            <li key={p} className="flex gap-2.5 text-[13px] leading-relaxed text-neutral-200">
              <span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 rounded-[2px] bg-violet-400" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{withInlineCode(p)}</span>
            </li>
          ))}
        </ul>
      ),
    })
  }
  if (answer.files.length > 0) {
    blocks.push({
      key: "files",
      node: (
        <ul aria-label="Files" className="space-y-1.5">
          {answer.files.map((f) => (
            <li key={f.path}>
              <button
                type="button"
                onClick={() => onFile(f.path, f.why)}
                className="group flex w-full items-start gap-2.5 rounded-[6px] border border-sky-400/20 bg-sky-400/[0.05] px-2.5 py-2 text-left outline-none transition-colors hover:border-sky-400/40 hover:bg-sky-400/[0.1] focus-visible:ring-2 focus-visible:ring-white/50"
              >
                <FileCode2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" strokeWidth={2} />
                <span className="min-w-0 flex-1">
                  <span className="sr-only">Explain </span>
                  <span className="block font-mono text-[11.5px] leading-snug text-sky-100 [overflow-wrap:anywhere]">
                    <Breakable text={f.path} />
                  </span>
                  {f.why && <span className="mt-0.5 block text-[12px] leading-snug text-neutral-300">{withInlineCode(f.why)}</span>}
                </span>
                <ChevronRight aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300/70 transition-transform group-hover:translate-x-0.5" />
              </button>
            </li>
          ))}
        </ul>
      ),
    })
  }
  if (answer.commands.length > 0) blocks.push({ key: "commands", node: <Commands commands={answer.commands} /> })
  if (answer.watchOut) {
    blocks.push({
      key: "watch",
      node: (
        <Callout tone="amber" icon={TriangleAlert} label="Watch out">
          {withInlineCode(answer.watchOut)}
        </Callout>
      ),
    })
  }
  if (answer.followUps.length > 0) {
    blocks.push({
      key: "follow",
      node: (
        <ul aria-label="Follow-up questions" className="flex flex-wrap gap-1.5 pt-1">
          {answer.followUps.map((q) => (
            <li key={q} className="min-w-0 max-w-full">
              <button
                type="button"
                onClick={() => onSend(q)}
                className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-[4px] border border-white/10 bg-white/[0.03] px-3 py-1.5 text-left text-[12px] leading-snug text-neutral-200 outline-none transition-colors hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
              >
                <CornerDownRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-sky-300" strokeWidth={2} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{q}</span>
              </button>
            </li>
          ))}
        </ul>
      ),
    })
  }

  return (
    <div className="space-y-3">
      <div className="rounded-[6px] border border-[#39d353]/20 bg-[#39d353]/[0.05] p-3">
        <p className="mb-1 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7ee787]">
          <Zap aria-hidden="true" className="h-3 w-3" strokeWidth={2.5} />
          Short answer
        </p>
        <TypedLine text={answer.tldr} animate={fresh} className="text-[13px] font-medium leading-relaxed text-neutral-50 [overflow-wrap:anywhere]" />
      </div>
      {blocks.map((b, i) => (
        <div key={b.key} className={fresh ? "gl-rise" : undefined} style={cssVars({ "--d": `${450 + i * 110}ms` })}>
          {b.node}
        </div>
      ))}
    </div>
  )
}

/** The hint inside the empty input changes every few seconds, so the field suggests what to ask. */
function RotatingPlaceholder({ paused }: { paused: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (paused || prefersReducedMotion()) return
    const id = window.setInterval(() => setI((n) => (n + 1) % ASK_PLACEHOLDERS.length), 3600)
    return () => window.clearInterval(id)
  }, [paused])
  return (
    <span key={i} aria-hidden="true" className="gl-ph pointer-events-none absolute left-0 right-0 top-0 truncate py-2.5 text-base leading-snug text-[#7d8590] sm:text-[13.5px]">
      {ASK_PLACEHOLDERS[i]}
    </span>
  )
}

interface ChatApi {
  /** Puts a question in the input (send = false) or asks it straight away (send = true). */
  ask: (text: string, send: boolean) => void
}

function ChatEmptyState({ subject, suggestions, onSend }: { subject: string; suggestions: { icon: LucideIcon; tone: Tone; q: string }[]; onSend: (text: string) => void }) {
  return (
    <div className="px-4 py-4 sm:px-5">
      <p className="text-[13px] leading-relaxed text-neutral-400">
        Ask anything about this {subject}. It already has what GitLense found, so answers start with the point and stay short. Add <span className="text-neutral-100">&quot;in detail&quot;</span> to a question for a longer one.
      </p>
      <ul className="mt-3 space-y-2">
        {suggestions.map((suggestion) => (
          <li key={suggestion.q}>
            <button type="button" onClick={() => onSend(suggestion.q)} className="group flex min-h-[44px] w-full items-center gap-2.5 rounded-[6px] border border-white/[0.08] bg-[#0d1117] px-3 py-2 text-left outline-none transition-colors hover:border-white/20 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-white/50">
              <span aria-hidden="true" className="shrink-0 text-neutral-500 transition-colors group-hover:text-[#39d353]">›</span>
              <span className="min-w-0 flex-1 text-[12.5px] font-medium leading-snug text-neutral-100 [overflow-wrap:anywhere]">{suggestion.q}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ChatMessageItem({ message, isLast, onRetry, onSend, onFile }: { message: ChatMessage; isLast: boolean; onRetry: () => void; onSend: (text: string) => void; onFile: (path: string, why?: string) => void }) {
  if (message.role === "user") {
    return (
      <div data-msg={message.id} className="gl-rise flex justify-end">
        <p className="max-w-[88%] whitespace-pre-wrap rounded-[6px] border border-[#39d353]/25 bg-[#39d353]/10 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-neutral-50 [overflow-wrap:anywhere]">{message.content}</p>
      </div>
    )
  }
  if (message.failed) {
    return (
      <div data-msg={message.id} role="alert" className="gl-rise flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-rose-500/25 bg-rose-500/10 text-rose-400"><AlertIcon className="h-3.5 w-3.5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-relaxed text-rose-200 [overflow-wrap:anywhere]">{message.content}</p>
          {isLast && (
            <button type="button" onClick={onRetry} className={cn(ACTION_BTN, "mt-2 px-2.5")}>
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
              Try again
            </button>
          )}
        </div>
      </div>
    )
  }
  return (
    <div data-msg={message.id} className="gl-rise flex gap-3">
      <AssistantMark />
      <div className="min-w-0 flex-1">
        {message.answer ? <AnswerView answer={message.answer} fresh={Boolean(message.fresh)} onSend={onSend} onFile={(path, why) => onFile(path, why)} /> : <Markdown>{message.content}</Markdown>}
        <div className="-ml-2 mt-2">
          <CopyButton text={message.content} label="Copy answer" className="w-auto border-transparent bg-transparent px-2 text-neutral-400 lg:h-7"><span>Copy</span></CopyButton>
        </div>
      </div>
    </div>
  )
}

function ChatTranscript({ messages, waiting, listRef, scrolls, onRetry, onSend, onFile }: { messages: ChatMessage[]; waiting: boolean; listRef: RefObject<HTMLDivElement | null>; scrolls: boolean; onRetry: () => void; onSend: (text: string) => void; onFile: (path: string, why?: string) => void }) {
  return (
    <div ref={listRef} role="log" aria-label="Conversation" tabIndex={scrolls ? 0 : undefined} hidden={messages.length === 0} className="gl-scroll relative min-h-0 max-h-[min(62dvh,560px)] flex-1 space-y-5 overflow-y-auto px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40 sm:px-5 xl:max-h-none">
      {messages.map((message, index) => (
        <ChatMessageItem key={message.id} message={message} isLast={index === messages.length - 1} onRetry={onRetry} onSend={onSend} onFile={onFile} />
      ))}
      {waiting && <Thinking />}
    </div>
  )
}

function ChatComposer({ uid, a, level, onLevel, input, focused, waiting, nearLimit, hasMessages, onInputChange, onFocusChange, onFit, onSend, onStop, onClear }: {
  uid: string; a: Analysis; level: Level; onLevel: (level: Level) => void; input: string; focused: boolean; waiting: boolean; nearLimit: boolean; hasMessages: boolean;
  onInputChange: (value: string) => void; onFocusChange: (focused: boolean) => void; onFit: () => void; onSend: (text: string) => void; onStop: () => void; onClear: () => void;
}) {
  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); if (waiting) onStop(); else onSend(input) }} className="border-t border-white/[0.06] p-3 sm:p-4">
      <div className="gl-ask flex items-end gap-2 rounded-[6px] border border-white/10 bg-[#0d1117] p-1.5 pl-3">
        <label htmlFor={`${uid}-ask`} className="sr-only">Ask a question about {a.owner}/{a.repo}</label>
        <span aria-hidden="true" className="select-none self-start pt-[11px] font-semibold leading-none text-[#39d353]">&gt;</span>
        <div className="relative min-w-0 flex-1">
          {!input && <RotatingPlaceholder paused={focused} />}
          <textarea
            id={`${uid}-ask`} rows={1} maxLength={CHAT_LIMIT} value={input}
            onChange={(event) => { onInputChange(event.target.value); onFit() }}
            onFocus={() => onFocusChange(true)} onBlur={() => onFocusChange(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                event.preventDefault()
                onSend(input)
              }
            }}
            className="gl-scroll relative block max-h-36 min-h-[40px] w-full resize-none bg-transparent py-2.5 text-base leading-snug text-neutral-50 outline-none sm:text-[13.5px]"
          />
        </div>
        {waiting ? (
          <Button type="submit" aria-label="Stop" title="Stop" className="h-10 w-10 shrink-0 rounded-[6px] bg-neutral-100 p-0 text-neutral-900 hover:bg-white focus-visible:ring-2 focus-visible:ring-white/70 lg:h-9 lg:w-9"><Square aria-hidden="true" className="h-3.5 w-3.5 fill-current" /></Button>
        ) : (
          <Button type="submit" aria-label="Send" title="Send" disabled={!input.trim()} className="h-10 w-10 shrink-0 rounded-[6px] bg-[#39d353] p-0 text-neutral-950 transition-[transform,filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-white/70 active:scale-90 disabled:bg-[#39d353]/20 disabled:text-[#39d353]/60 lg:h-9 lg:w-9"><CornerDownLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} /></Button>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 px-1 text-[11.5px] text-neutral-400">
        <p className="min-w-0">
          <span className="hidden [@media(pointer:fine)]:inline">Enter sends, Shift+Enter adds a line.</span>
          <span className="[@media(pointer:fine)]:hidden">Answers use the analysis above</span>
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <LevelMenu value={level} onChange={onLevel} short className="h-8 px-2.5 text-[12px] lg:h-8" />
          {nearLimit && <span className="font-mono tabular-nums text-amber-300">{input.length}/{CHAT_LIMIT}</span>}
          {hasMessages && (
            <button type="button" onClick={onClear} className="-my-1 inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2 text-neutral-300 outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />Clear chat</button>
          )}
        </div>
      </div>
    </form>
  )
}

function ChatPanel({ a, level, onLevel, onFile, apiRef }: { a: Analysis; level: Level; onLevel: (l: Level) => void; onFile: (path: string, why?: string) => void; apiRef: RefObject<ChatApi | null> }) {
  const uid = useId()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [waiting, setWaiting] = useState(false)
  const [focused, setFocused] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const textRef = useRef<HTMLTextAreaElement | null>(null)
  const idRef = useRef(0)
  const scrolls = useOverflowY(listRef)

  useEffect(() => () => { abortRef.current?.abort() }, [])

  useEffect(() => {
    const list = listRef.current
    if (!list || messages.length === 0) return
    const last = messages[messages.length - 1]
    const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth"
    if (last.role === "assistant" && !last.failed) {
      const element = list.querySelector<HTMLElement>(`[data-msg="${last.id}"]`)
      if (element) {
        list.scrollTo({ top: Math.max(0, element.offsetTop - 12), behavior })
        return
      }
    }
    list.scrollTo({ top: list.scrollHeight, behavior })
  }, [messages, waiting])

  const nextId = () => { idRef.current += 1; return idRef.current }
  const fit = () => {
    const element = textRef.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${Math.min(element.scrollHeight, 144)}px`
  }

  async function request(history: ChatMessage[]) {
    const controller = new AbortController()
    abortRef.current = controller
    setWaiting(true)
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: a.url, analysis: serializeForChat(a), messages: history.slice(-HISTORY_LIMIT).map(({ role, content }) => ({ role, content })), expertiseLevel: level }),
        signal: controller.signal,
      })
      if (!res.ok) throw await readError(res)
      const data = rec(await res.json())
      const answer = parseAnswer(data?.answer)
      const reply = typeof data?.reply === "string" ? data.reply.trim() : ""
      if (!answer && !reply) throw new Error("The reply came back empty. Try asking again.")
      window.dispatchEvent(new CustomEvent("usage:updated"))
      const messageId = nextId()
      setMessages((prev) => [...prev, { id: messageId, role: "assistant", content: reply, answer, fresh: true }])
    } catch (err) {
      if (isAbort(err)) return
      const messageId = nextId()
      setMessages((prev) => [...prev, { id: messageId, role: "assistant", failed: true, content: describeError(err, "Couldn't get a reply. Try again.") }])
    } finally {
      if (abortRef.current === controller) { abortRef.current = null; setWaiting(false) }
    }
  }

  function send(text: string) {
    const content = text.trim().slice(0, CHAT_LIMIT)
    if (!content || waiting) return
    const history = [...messages.filter((message) => !message.failed).map((message) => ({ ...message, fresh: false })), { id: nextId(), role: "user" as const, content }]
    setMessages(history)
    setInput("")
    if (textRef.current) textRef.current.style.height = "auto"
    void request(history)
  }

  function retry() {
    if (waiting) return
    const history = messages.filter((message) => !message.failed)
    setMessages(history)
    void request(history)
  }

  function clear() {
    abortRef.current?.abort()
    abortRef.current = null
    setWaiting(false)
    setMessages([])
    textRef.current?.focus()
  }

  useImperativeHandle(apiRef, () => ({
    ask: (text, go) => {
      if (go) { send(text); return }
      setInput(text.slice(0, CHAT_LIMIT))
      window.requestAnimationFrame(() => { fit(); textRef.current?.focus({ preventScroll: true }) })
    },
  }))

  const firstFile = a.result?.startFiles[0]?.path
  const issueOnly = Boolean(a.issue) && !a.result && !a.raw
  const subject = issueOnly && a.issue ? (a.issue.facts.kind === "pull" ? "pull request" : "issue") : "repo"
  const suggestions: { icon: LucideIcon; tone: Tone; q: string }[] = a.issue
    ? issueSuggestions(a.issue.facts, a.issue.brief?.where[0]?.path)
    : [
        { icon: Play, tone: "sky", q: `How do I run ${a.repo} locally?` },
        { icon: Compass, tone: "violet", q: firstFile ? `Why should I start with ${firstFile}?` : `How is ${a.repo} organized?` },
        { icon: GitPullRequest, tone: "lime", q: "What must I do before opening a pull request?" },
      ]

  return (
    <Card id="gl-chat" className={cn("gl-rise relative flex min-w-0 scroll-mt-20 flex-col overflow-hidden", PANEL, "xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)]")} style={cssVars({ "--d": "120ms" })}>
      <section aria-label={`Ask about ${a.owner}/${a.repo}${issueOnly && a.issue ? `#${a.issue.facts.number}` : ""}`} className="flex min-h-0 flex-1 flex-col">
        <header className="flex min-h-[46px] items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2 sm:px-5">
          <h3 className="min-w-0 truncate text-[12px] font-semibold text-neutral-300">gitlense <span className="text-neutral-500">·</span> <span className="text-[#39d353]">ask</span></h3>
          <span className="shrink-0 text-[11px] text-neutral-400">short answers</span>
        </header>
        {messages.length === 0 && <ChatEmptyState subject={subject} suggestions={suggestions} onSend={send} />}
        <ChatTranscript messages={messages} waiting={waiting} listRef={listRef} scrolls={scrolls} onRetry={retry} onSend={send} onFile={onFile} />
        <ChatComposer
          uid={uid} a={a} level={level} onLevel={onLevel} input={input} focused={focused} waiting={waiting}
          nearLimit={input.length > CHAT_LIMIT * 0.8} hasMessages={messages.length > 0}
          onInputChange={setInput} onFocusChange={setFocused} onFit={fit} onSend={send}
          onStop={() => abortRef.current?.abort()} onClear={clear}
        />
      </section>
    </Card>
  )
}

/** On small screens the chat is at the bottom of a long page, so a button floats until it comes into view. */
function AskFab({ onClick, label = "Ask about this repo" }: { onClick: () => void; label?: string }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = document.getElementById("gl-chat")
    if (!el || typeof IntersectionObserver === "undefined") return
    const io = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), { threshold: 0.05 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <button
      type="button"
      onClick={onClick}
      inert={!visible}
      className={cn(
        "fixed bottom-4 right-4 z-40 inline-flex h-12 items-center gap-2 rounded-[6px] bg-[#39d353] px-4 text-[13px] font-semibold text-neutral-950 outline-none transition-[opacity,transform] duration-300 focus-visible:ring-2 focus-visible:ring-white xl:hidden",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      )}
    >
      <MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
      {label}
    </button>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Page
// ────────────────────────────────────────────────────────────────────────────

function getResultNavItems(result: AnalysisResult | null, issue: IssueState | null): { id: string; label: string; icon: LucideIcon; tone: Tone }[] {
  if (!result) return []
  return [
    ...(issue ? [{ id: "gl-issue", label: issue.facts.kind === "pull" ? "Pull request" : "Issue", icon: CircleDot, tone: "amber" as Tone }] : []),
    { id: "gl-overview", label: "Overview", icon: BookOpen, tone: "sky" },
    { id: "gl-roadmap", label: "Roadmap", icon: Route, tone: "lime" },
    ...(result.areas.length > 0 ? [{ id: "gl-areas", label: "Areas", icon: FolderTree, tone: "violet" as Tone }] : []),
    { id: "gl-files", label: "Start files", icon: FileCode2, tone: "sky" },
    ...(result.tech.length > 0 ? [{ id: "gl-stack", label: "Stack", icon: Layers, tone: "amber" as Tone }] : []),
  ]
}

function ResultMainSections({ a, level, issue, issueOnly, nav, onRerun, onWhole, onAsk, onFile, onOpenArea, onOpenTech, headingRef, repoHeadingRef }: {
  a: Analysis; level: Level; issue: IssueState | null; issueOnly: boolean; nav: { id: string; label: string; icon: LucideIcon; tone: Tone }[];
  onRerun: () => void; onWhole: () => void; onAsk: () => void; onFile: (path: string, why?: string) => void;
  onOpenArea: (area: Area) => void; onOpenTech: (tech: TechItem) => void; headingRef: RefObject<HTMLHeadingElement | null>; repoHeadingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const result = a.result
  return (
    <div className="min-w-0 space-y-6 sm:space-y-8">
      {issue && <IssueSection a={a} issue={issue} level={level} onRerun={onRerun} onAsk={onAsk} headingRef={headingRef} onFile={onFile} onWhole={issueOnly ? onWhole : undefined} />}
      {!issueOnly && (
        <>
          <RepoHeader a={a} level={level} onRerun={onRerun} onAsk={onAsk} headingRef={issue ? repoHeadingRef : headingRef} />
          {result ? (
            <>
              <JumpNav items={nav} />
              <Overview r={result} />
              <Glance a={a} />
              <Roadmap a={a} onFile={onFile} />
              <AreaGrid areas={result.areas} onOpen={onOpenArea} />
              <StartFiles files={result.startFiles} repoUrl={a.url} onFile={onFile} />
              <TechGrid tech={result.tech} onOpen={onOpenTech} />
            </>
          ) : (
            <>
              <Glance a={a} />
              <RawAnswer text={a.raw} />
            </>
          )}
          <HuntCta repo={`${a.owner}/${a.repo}`} />
        </>
      )}
    </div>
  )
}

function ResultView({ a, level, onLevel, onRerun, onWhole, headingRef }: { a: Analysis; level: Level; onLevel: (l: Level) => void; onRerun: () => void; onWhole: () => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const chatApi = useRef<ChatApi | null>(null)
  const repoHeadingRef = useRef<HTMLHeadingElement | null>(null)
  const issue = a.issue ?? null
  const issueOnly = Boolean(issue) && !a.result && !a.raw
  const subject = issueOnly && issue ? (issue.facts.kind === "pull" ? "pull request" : "issue") : "repo"
  const nav = getResultNavItems(a.result, issue)

  const scrollToChat = () => document.getElementById("gl-chat")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" })
  const focusChat = () => {
    scrollToChat()
    document.querySelector<HTMLTextAreaElement>("#gl-chat textarea")?.focus({ preventScroll: true })
  }
  const askAbout = (text: string) => {
    setDetail(null)
    scrollToChat()
    chatApi.current?.ask(text, false)
  }
  const openFile = (path: string, why = "") => setDetail({ kind: "file", path, why, back: null })
  const openArea = (area: Area) => setDetail({ kind: "area", area })
  const openTech = (tech: TechItem) => setDetail({ kind: "tech", tech })

  return (
    <>
      <div className="mt-6 grid gap-6 sm:mt-8 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start xl:gap-8">
        <ResultMainSections
          a={a} level={level} issue={issue} issueOnly={issueOnly} nav={nav} onRerun={onRerun} onWhole={onWhole}
          onAsk={focusChat} onFile={openFile} onOpenArea={openArea} onOpenTech={openTech} headingRef={headingRef} repoHeadingRef={repoHeadingRef}
        />
        <ChatPanel key={a.id} a={a} level={level} onLevel={onLevel} onFile={openFile} apiRef={chatApi} />
      </div>
      <DetailSheet a={a} detail={detail} level={level} onChange={setDetail} onAsk={askAbout} />
      <AskFab onClick={focusChat} label={`Ask about this ${subject}`} />
    </>
  )
}

type Phase = "idle" | "loading" | "done" | "error"

function HuntContextNote({ fromHunt, huntItem, onClear }: { fromHunt: { label: string } | null; huntItem: LinkItem | null; onClear: () => void }) {
  if (!fromHunt) return null
  const description = huntItem
    ? `GitLense reads this ${huntItem.kind === "pull" ? "pull request" : "issue"} and explains it. It only starts when you press Analyze.`
    : "GitLense reads the whole repository and only starts when you press Analyze."
  return (
    <p role="status" className="mt-1.5 flex items-start gap-2 px-1.5 text-left text-[12px] leading-relaxed text-neutral-400">
      <CircleDot aria-hidden="true" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-neutral-300" strokeWidth={2} />
      <span>
        From Hunt: <span className="font-mono text-neutral-200">{fromHunt.label}</span>. {description}{" "}
        <button type="button" onClick={onClear} aria-label="Clear the link from Hunt" className="cursor-pointer rounded-sm text-neutral-200 underline underline-offset-4 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/50">Clear</button>
      </span>
    </p>
  )
}

function GitLenseComposerArea({ hero, composer }: { hero: boolean; composer: ReactNode }) {
  return hero ? <Hero composer={composer} /> : <><h1 className="sr-only">GitLense</h1><div className="gl-rise">{composer}</div></>
}

function GitLenseProgressState({ phase, progress, onCancel }: { phase: Phase; progress: Progress | null; onCancel: () => void }) {
  if (phase !== "loading" || !progress) return null
  return (
    <div className="mt-5 sm:mt-6">
      {progress.item ? <IssueProgress key={progress.run} p={progress} onCancel={onCancel} /> : <AnalysisProgress key={progress.run} p={progress} onCancel={onCancel} />}
      <ResultSkeleton />
    </div>
  )
}

function GitLenseErrorState({ phase, failedItem, error, onRetry, onFocusInput }: { phase: Phase; failedItem: "issue" | "pull" | null; error: string; onRetry: () => void; onFocusInput: () => void }) {
  if (phase !== "error") return null
  const title = failedItem ? `Couldn't read this ${failedItem === "pull" ? "pull request" : "issue"}` : "Couldn't analyze this repo"
  return (
    <div className="mt-5 sm:mt-6">
      <StatePanel title={title} message={error}>
        <Button type="button" onClick={onRetry} className={ANALYZE_BTN}><RefreshCw aria-hidden="true" className="h-4 w-4" strokeWidth={2} />Try again</Button>
        <Button type="button" variant="outline" onClick={onFocusInput} className={OUTLINE_BTN}>Edit URL</Button>
      </StatePanel>
    </div>
  )
}

function GitLenseDoneState({ phase, analysis, level, onLevel, onRerun, onWhole, headingRef }: { phase: Phase; analysis: Analysis | null; level: Level; onLevel: (level: Level) => void; onRerun: (analysis: Analysis) => void; onWhole: (analysis: Analysis) => void; headingRef: RefObject<HTMLHeadingElement | null> }) {
  if (phase !== "done" || !analysis) return null
  return <ResultView a={analysis} level={level} onLevel={onLevel} onRerun={() => onRerun(analysis)} onWhole={() => onWhole(analysis)} headingRef={headingRef} />
}

function GitLenseDiscovery({ phase, hero, onPick }: { phase: Phase; hero: boolean; onPick: (repo: string) => void }) {
  if (phase !== "idle" && phase !== "error") return null
  return (
    <div className={cn("space-y-16 sm:space-y-24", hero ? "mt-16 sm:mt-24" : "mt-14 sm:mt-20")}>
      <PopularRepos onPick={onPick} />
      <HowItWorks />
      <HuntCta />
    </div>
  )
}

function GitLensePageLayout({ hero, phase, composer, progress, onCancel, failedItem, error, onRetry, onFocusInput, analysis, level, onLevel, onRerun, onWhole, headingRef, onPick }: {
  hero: boolean; phase: Phase; composer: ReactNode; progress: Progress | null; onCancel: () => void;
  failedItem: "issue" | "pull" | null; error: string; onRetry: () => void; onFocusInput: () => void;
  analysis: Analysis | null; level: Level; onLevel: (level: Level) => void; onRerun: (analysis: Analysis) => void; onWhole: (analysis: Analysis) => void;
  headingRef: RefObject<HTMLHeadingElement | null>; onPick: (repo: string) => void;
}) {
  return (
    <div className="gl-root relative isolate min-h-svh overflow-x-clip bg-[#0d1117] text-neutral-200 antialiased selection:bg-white/20" style={{ colorScheme: "dark" }}>
      <style>{GL_CSS}</style>
      {hero && <div aria-hidden="true" className="gl-grid" />}
      <Navbar />
      <main aria-busy={phase === "loading"} className={cn("mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-[24px]", hero ? "pt-8 sm:pt-10" : "pt-6 sm:pt-8")}>
        <GitLenseComposerArea hero={hero} composer={composer} />
        <GitLenseProgressState phase={phase} progress={progress} onCancel={onCancel} />
        <GitLenseErrorState phase={phase} failedItem={failedItem} error={error} onRetry={onRetry} onFocusInput={onFocusInput} />
        <GitLenseDoneState phase={phase} analysis={analysis} level={level} onLevel={onLevel} onRerun={onRerun} onWhole={onWhole} headingRef={headingRef} />
        <GitLenseDiscovery phase={phase} hero={hero} onPick={onPick} />
      </main>
    </div>
  )
}

function GitLensePageContent() {
  const [level, setLevel] = useState<Level>("Architect")
  const [url, setUrl] = useState("")
  const [phase, setPhase] = useState<Phase>("idle")
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState("")
  const [failedItem, setFailedItem] = useState<"issue" | "pull" | null>(null)
  const [invalid, setInvalid] = useState(false)
  // Hunt opens this page with ?url=<issue link>. That only fills the box: nothing runs until Analyze is pressed.
  const huntParam = useSyncExternalStore(noopSubscribe, () => new URLSearchParams(window.location.search).get("url") ?? "", () => "")
  const [seed, setSeed] = useState<{ param: string; value: string; label: string } | null>(null)
  if (huntParam && seed?.param !== huntParam) {
    const link = parseHuntLink(huntParam)
    setSeed({ param: huntParam, value: link?.value ?? "", label: link?.label ?? "" })
    if (link) setUrl(link.value)
  }
  const fromHunt = seed && seed.value && url === seed.value && phase === "idle" ? seed : null
  const huntItem = fromHunt ? (parseRepoInput(fromHunt.value)?.item ?? null) : null
  const inputId = useId()
  const abortRef = useRef<AbortController | null>(null)
  const runRef = useRef(0)
  // What the last run was, so "Try again" repeats exactly that, including an issue kept on top of a repository run.
  const lastRun = useRef<{ target: string; carry: IssueState | null }>({ target: "", carry: null })
  const headingRef = useRef<HTMLHeadingElement | null>(null)

  useEffect(
    () => () => {
      abortRef.current?.abort()
    },
    []
  )

  // When a result lands, focus its heading so keyboard and screen-reader users start reading there.
  const doneId = phase === "done" ? (analysis?.id ?? null) : null
  useEffect(() => {
    if (doneId !== null) headingRef.current?.focus({ preventScroll: true })
  }, [doneId])

  const focusInput = () => document.getElementById(inputId)?.focus()

  function clearHuntLink() {
    setUrl("")
    window.history.replaceState(null, "", window.location.pathname)
    focusInput()
  }

  async function runGitLense(target: string, opts: { carry?: IssueState | null } = {}) {
    if (phase === "loading") return
    const parsed = parseRepoInput(target)
    if (!parsed) {
      setInvalid(true)
      focusInput()
      return
    }
    setInvalid(false)
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    runRef.current += 1
    const run = runRef.current
    // A link to an issue or a pull request gets a brief about that item. The whole repository is one tap away
    // afterwards, and it keeps the item on top (`carry`).
    const item = parsed.item
    const carry = item ? null : (opts.carry ?? null)
    lastRun.current = { target, carry }

    const live: { facts: Facts | null; meta: RepoMeta; issue: IssueFacts | null } = { facts: null, meta: {}, issue: null }
    const patch = (p: Partial<Progress>) => setProgress((cur) => (cur && cur.run === run ? { ...cur, ...p } : cur))
    setProgress({ run, owner: parsed.owner, repo: parsed.repo, level, facts: null, meta: {}, overview: "wait", roadmap: "wait", item: item ? { kind: item.kind, number: item.number } : null, issue: null, brief: "wait" })
    setError("")
    setPhase("loading")

    try {
      const res = await fetch(item ? "/api/gitlense/issue" : "/api/gitlense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item ? { url: item.url, expertiseLevel: level } : { repoUrl: parsed.url, expertiseLevel: level }),
        signal: controller.signal,
      })
      if (!res.ok) throw await readError(res)

      // The server reports what it is doing as it does it. Only the final event decides success.
      const out: { analysis: Analysis | null; failure: ApiError | null } = { analysis: null, failure: null }
      await readNdjson(res, (event) => {
        if (run !== runRef.current) return
        switch (event.t) {
          case "issue":
            live.issue = parseIssueFacts(event.issue)
            patch({ issue: live.issue })
            break
          case "facts":
            live.facts = parseFacts(event.facts)
            live.meta = parseMeta(event)
            patch({ facts: live.facts, meta: live.meta })
            break
          case "write": {
            const state: PartState = event.state === "start" ? "write" : event.state === "fallback" ? "fallback" : "done"
            if (event.part === "overview") patch({ overview: state })
            else if (event.part === "roadmap") patch({ roadmap: state })
            else if (event.part === "brief") patch({ brief: state })
            break
          }
          case "result":
          case "brief":
          case "raw":
            out.analysis = item ? toIssueAnalysis(event, parsed, level, run, live) : toAnalysis(event, parsed, level, run, live)
            break
          case "error":
            out.failure = new ApiError(num(event.status, 500), typeof event.message === "string" ? event.message : "")
            break
        }
      })
      if (run !== runRef.current) return
      if (out.failure) throw out.failure
      if (!out.analysis) throw new Error(item ? "The connection closed before the brief was ready. Try again." : "The connection closed before the analysis finished. Try again.")
      setAnalysis(carry ? { ...out.analysis, issue: carry } : out.analysis)
      setPhase("done")
      window.dispatchEvent(new CustomEvent("usage:updated"))
    } catch (err) {
      if (isAbort(err) || run !== runRef.current) return
      setFailedItem(item?.kind ?? null)
      setError(describeError(err, item ? "Couldn't read this issue. Try again." : "Couldn't analyze this repository. Try again."))
      setPhase("error")
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  function cancel() {
    abortRef.current?.abort()
    abortRef.current = null
    runRef.current += 1
    setPhase(analysis ? "done" : "idle")
    // The server may already have counted the run; ask the usage meter to refresh.
    window.dispatchEvent(new CustomEvent("usage:updated"))
  }

  /** Re-runs what the result shows at the current level: the brief for an issue alone, the repository (with its issue on top) otherwise. */
  function rerun(a: Analysis) {
    const issueOnly = Boolean(a.issue) && !a.result && !a.raw
    void runGitLense(issueOnly ? issueUrl(a) : a.url, { carry: issueOnly ? null : (a.issue ?? null) })
  }

  function pick(repo: string) {
    setUrl(`github.com/${repo}`)
    setInvalid(false)
    const el = document.getElementById(inputId)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" })
  }

  // The big first-visit layout is only for a fresh page; after a failure the compact bar and the error sit together, in view.
  const hero = phase === "idle"
  const composer = (
    <Composer
      variant={hero ? "hero" : "bar"}
      inputId={inputId}
      value={url}
      onChange={(v) => {
        setUrl(v)
        if (invalid) setInvalid(false)
      }}
      onSubmit={() => void runGitLense(url)}
      busy={phase === "loading"}
      invalid={invalid}
      level={level}
      onLevel={setLevel}
      note={<HuntContextNote fromHunt={fromHunt} huntItem={huntItem} onClear={clearHuntLink} />}
    />
  )

  return (
    <GitLensePageLayout
      hero={hero}
      phase={phase}
      composer={composer}
      progress={progress}
      onCancel={cancel}
      failedItem={failedItem}
      error={error}
      onRetry={() => void runGitLense(lastRun.current.target || url, { carry: lastRun.current.carry })}
      onFocusInput={focusInput}
      analysis={analysis}
      level={level}
      onLevel={setLevel}
      onRerun={rerun}
      onWhole={(result) => void runGitLense(result.url, { carry: result.issue ?? null })}
      headingRef={headingRef}
      onPick={pick}
    />
  )
}

export default function GitLensePage() {
  return (
    <RequireAuth>
      <GitLensePageContent />
    </RequireAuth>
  )
}
