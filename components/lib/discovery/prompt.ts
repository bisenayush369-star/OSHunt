// Reads a sentence such as "a self-hosted alternative to Notion in TypeScript, updated this month" into the parts GitHub can
// search on. Plain rules and word lists: no model, no network, no key. The same text always gives the same plan, the page
// shows every part so the person can see how they were read, and any part can be taken out again.
//
// `Plan` is the one shape the search box, the filters, the address and /api/discovery/search all share, so a part that is
// removed in one place is gone everywhere. Nothing in a plan reaches GitHub as free text: `buildGithubSearch` writes every
// qualifier itself from validated values.

import type { SortOption } from "@/components/types/discovery"

export type Archived = "hide" | "only"

export interface Plan {
  /** Words looked for in names, descriptions and topics. A quoted phrase keeps its quotes. */
  keywords: string[]
  /** Languages as GitHub spells them. Several mean "any of these". */
  languages: string[]
  /** A GitHub license key such as "mit" or "apache-2.0". */
  license: string | null
  /** Owner: a person or an organisation. */
  org: string | null
  minStars: number | null
  maxStars: number | null
  minForks: number | null
  /** Pushed to within this many days. */
  pushedDays: number | null
  /** Created within this many days. */
  createdDays: number | null
  archived: Archived | null
  /** Only repositories that have at least one open issue labelled "good first issue". */
  goodFirst: boolean
  /** Only repositories that have at least one open issue labelled "help wanted". */
  helpWanted: boolean
  /** Only repositories their owner marked as a template (a starting point to copy). */
  template: boolean
  /** Set only when the text asked for an order ("most starred"); null leaves the choice to the Sort control. */
  sort: SortOption | null
}

export const emptyPlan = (): Plan => ({
  keywords: [],
  languages: [],
  license: null,
  org: null,
  minStars: null,
  maxStars: null,
  minForks: null,
  pushedDays: null,
  createdDays: null,
  archived: null,
  goodFirst: false,
  helpWanted: false,
  template: false,
  sort: null,
})

export const MAX_PROMPT = 300
export const MAX_KEYWORDS = 8
export const MAX_LANGUAGES = 4
const MAX_COUNT = 10_000_000
const MAX_DAYS = 3650
/** GitHub rejects a search string longer than 256 characters. */
const MAX_QUERY = 250

export const LICENSES: ReadonlyArray<{ key: string; label: string }> = [
  { key: "mit", label: "MIT" },
  { key: "apache-2.0", label: "Apache 2.0" },
  { key: "gpl-3.0", label: "GPL 3.0" },
  { key: "gpl-2.0", label: "GPL 2.0" },
  { key: "agpl-3.0", label: "AGPL 3.0" },
  { key: "lgpl-3.0", label: "LGPL 3.0" },
  { key: "bsd-3-clause", label: "BSD 3-Clause" },
  { key: "bsd-2-clause", label: "BSD 2-Clause" },
  { key: "mpl-2.0", label: "MPL 2.0" },
  { key: "isc", label: "ISC" },
  { key: "unlicense", label: "Unlicense" },
  { key: "cc0-1.0", label: "CC0" },
]
export const licenseLabel = (key: string) => LICENSES.find(l => l.key === key)?.label ?? key

const SORTS: ReadonlyArray<SortOption> = ["best-match", "stars", "forks", "updated", "trending", "reliable"]

// ─── Word lists ─────────────────────────────────────────────────────────────

// Order matters: the more specific spelling of a family goes first.
const LICENSE_WORDS: ReadonlyArray<readonly [string, RegExp]> = [
  ["gpl-2.0", /(?:^|[^\w-])gpl[- ]?v?2(?:\.0)?(?!\w)/gi],
  ["agpl-3.0", /(?:^|[^\w-])agpl(?:[- ]?v?3(?:\.0)?)?(?!\w)/gi],
  ["lgpl-3.0", /(?:^|[^\w-])lgpl(?:[- ]?v?3(?:\.0)?)?(?!\w)/gi],
  ["gpl-3.0", /(?:^|[^\w-])gpl(?:[- ]?v?3(?:\.0)?)?(?!\w)/gi],
  ["bsd-2-clause", /(?:^|[^\w-])bsd[- ]?2(?:[- ]?clause)?(?!\w)/gi],
  ["bsd-3-clause", /(?:^|[^\w-])bsd(?:[- ]?3(?:[- ]?clause)?)?(?!\w)/gi],
  // "Apache" alone is also a family of projects (Apache Kafka), so a version or the word "license" must come with it.
  ["apache-2.0", /(?:^|[^\w-])(?:apache[- ]?v?2(?:\.0)?|apache\s+licen[sc]e[ds]?|licen[sc]e[ds]?\s+(?:under\s+)?apache)(?!\w)/gi],
  ["mpl-2.0", /(?:^|[^\w-])(?:mpl(?:[- ]?2(?:\.0)?)?|mozilla\s+public\s+licen[sc]e)(?!\w)/gi],
  ["mit", /(?:^|[^\w-])mit(?!\w)/gi],
  ["isc", /(?:^|[^\w-])isc(?!\w)/gi],
  ["unlicense", /(?:^|[^\w-])(?:unlicense|public\s+domain)(?!\w)/gi],
  ["cc0-1.0", /(?:^|[^\w-])cc0(?!\w)/gi],
]

// Short spellings (ts, js, py) must stand alone, so "ts-node", "js-yaml" and "next.js" are not read as languages.
const LANGUAGE_WORDS: ReadonlyArray<readonly [string, RegExp]> = [
  ["TypeScript", /(?:^|[^\w.])(?:typescript|ts)(?![\w-])/gi],
  ["JavaScript", /(?:^|[^\w.])(?:javascript|ecmascript|js)(?![\w-])/gi],
  ["Python", /(?:^|[^\w.])(?:python|py)(?![\w-])/gi],
  ["Rust", /(?:^|[^\w.])rust(?!\w)/gi],
  // "go" is also a verb, so it counts only with a word that says it is the language.
  ["Go", /(?:^|[^\w.])(?:golang|(?:in|with|using|via|for|written\s+in|built\s+with|made\s+with)\s+go(?![\w.-])|go(?=\s+(?:library|libraries|lib|libs|package|packages|module|modules|cli|clis|tool|tools|framework|frameworks|server|servers|router|http|api|apis|web|backend|project|projects|app|apps|sdk|client|implementation)(?!\w)))(?!\w)/gi],
  ["Java", /(?:^|[^\w.])java(?!\w)/gi],
  ["Kotlin", /(?:^|[^\w.])kotlin(?!\w)/gi],
  ["Swift", /(?:^|[^\w.])swift(?!\w)/gi],
  ["Ruby", /(?:^|[^\w.])ruby(?!\w)/gi],
  ["PHP", /(?:^|[^\w.])php(?!\w)/gi],
  ["Dart", /(?:^|[^\w.])dart(?!\w)/gi],
  ["Scala", /(?:^|[^\w.])scala(?!\w)/gi],
  ["Elixir", /(?:^|[^\w.])elixir(?!\w)/gi],
  ["Haskell", /(?:^|[^\w.])haskell(?!\w)/gi],
  ["Lua", /(?:^|[^\w.])lua(?!\w)/gi],
  ["Zig", /(?:^|[^\w.])zig(?!\w)/gi],
  ["C++", /(?:^|[^\w+])(?:c\+\+|cpp)(?![\w+])/gi],
  ["C#", /(?:^|[^\w])(?:c#|c-sharp|csharp)(?!\w)/gi],
]
const LANGUAGE_NAMES = new Map(LANGUAGE_WORDS.map(([name]) => [name.toLowerCase(), name]))
LANGUAGE_NAMES.set("ts", "TypeScript")
LANGUAGE_NAMES.set("js", "JavaScript")
LANGUAGE_NAMES.set("py", "Python")
LANGUAGE_NAMES.set("golang", "Go")
LANGUAGE_NAMES.set("cpp", "C++")
LANGUAGE_NAMES.set("csharp", "C#")

// Words that say how to read the text and carry nothing to search for.
const STOP = new Set(
  (
    "a an the and or nor of to for in on at by with without within from into onto over under about around as than then so such " +
    "that which who whom whose this these those is are was were be been being am it its i me my mine we our us you your they them their " +
    "can could should would will shall do does did done has have had having not no nor yes " +
    "want wanted need needed needs wish like likes liked looking look search searching searched find finding show showing give giving get getting " +
    "make makes made making use used using useful help helps helping let lets please pls thanks thank hey hi hello " +
    "any some something anything someone whatever thing things stuff there here also just only very really quite pretty more most much many " +
    "good great nice cool awesome amazing excellent decent better " +
    "free licence license licenced licensed github gitlab repo repos repository repositories project projects tool tools app apps application applications " +
    "software program programs resource resources solution solutions option options kind sort type types way ways " +
    "up down out off too etc eg ie vs versus per via each every all both either neither other another own same different " +
    "if when while where why how what whatever whichever whether because since until before after during again once " +
    "one two three four five six seven eight nine ten first second third new newest latest recent recently " +
    "star stars forks fork archived active actively maintained updated " +
    "built created published developed owned authored written released launched started " +
    "but suggest suggested recommend recommended list provide offer runs works work"
  ).split(/\s+/),
)

// Describing words. They narrow a search a lot while meaning little, so they are the first to go when nothing matches.
const SOFT = new Set(
  (
    "lightweight light fast faster quick quickly simple easy modern minimal minimalist small tiny powerful beautiful clean pretty lean " +
    "cheap secure private offline local flexible lightning blazing extensible customizable configurable robust elegant intuitive " +
    "library libraries lib libs package packages module modules sdk"
  ).split(/\s+/),
)

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12 }
const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30, quarter: 90, year: 365 }

// ─── Reading the text ───────────────────────────────────────────────────────

type State = { rest: string }

/** Removes every match of `re` from the text and returns what each one captured. */
function extract(state: State, re: RegExp): string[][] {
  const found: string[][] = []
  state.rest = state.rest.replace(re, (...args: unknown[]) => {
    // The callback gets: match, one value per group, offset, whole string. No named groups are used.
    found.push(args.slice(0, args.length - 2).map(v => (typeof v === "string" ? v : "")))
    return " "
  })
  return found
}

function toCount(digits: string, suffix?: string): number {
  const n = Number.parseFloat(digits.replace(/,/g, ""))
  if (!Number.isFinite(n) || n < 0) return 0
  const scale = suffix?.toLowerCase() === "k" ? 1_000 : suffix?.toLowerCase() === "m" ? 1_000_000 : 1
  return Math.min(MAX_COUNT, Math.round(n * scale))
}

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)([km])?`

/** The three ways a count is said: a range, an upper limit, a lower limit. `unit` is stars or forks. */
function countPatterns(unit: string) {
  return {
    range: new RegExp(String.raw`(?:^|[^\w.])(?:between\s+)?${NUM}\s*(?:-|–|to|and)\s*${NUM}\s*${unit}(?!\w)`, "gi"),
    max: new RegExp(String.raw`(?:^|\s)(?:under|below|less\s+than|fewer\s+than|at\s+most|up\s+to|max(?:imum)?(?:\s+of)?|<=?|≤)\s*${NUM}\s*${unit}(?!\w)`, "gi"),
    maxAfter: new RegExp(String.raw`(?:^|\s)${unit}\s*(?:<=?|≤|under|below)\s*${NUM}(?!\w)`, "gi"),
    min: new RegExp(String.raw`(?:^|\s)(?:over|above|more\s+than|at\s+least|min(?:imum)?(?:\s+of)?|greater\s+than|with|having|>=?|≥)?\s*${NUM}\s*\+?\s*${unit}(?:\s+or\s+(?:more|above|over))?(?!\w)`, "gi"),
    minAfter: new RegExp(String.raw`(?:^|\s)${unit}\s*(?:>=?|≥|over|above)\s*${NUM}(?!\w)`, "gi"),
  }
}
const STAR_UNIT = String.raw`(?:stars?|starred|⭐)`
const FORK_UNIT = String.raw`forks?`
const STAR_RE = countPatterns(STAR_UNIT)
const FORK_RE = countPatterns(FORK_UNIT)

function readCounts(state: State, re: ReturnType<typeof countPatterns>): { min: number | null; max: number | null } {
  let min: number | null = null
  let max: number | null = null
  for (const m of extract(state, re.range)) {
    let lo = toCount(m[1], m[2])
    const hi = toCount(m[3], m[4])
    // "5 to 10k stars" means 5k to 10k.
    if (!m[2] && m[4] && lo < hi && lo * 1_000 <= hi) lo = toCount(m[1], m[4])
    min = Math.min(lo, hi)
    max = Math.max(lo, hi)
  }
  for (const m of extract(state, re.max)) max = toCount(m[1], m[2])
  for (const m of extract(state, re.maxAfter)) max = toCount(m[1], m[2])
  for (const m of extract(state, re.min)) min = toCount(m[1], m[2])
  for (const m of extract(state, re.minAfter)) min = toCount(m[1], m[2])
  return { min: min === 0 ? null : min, max }
}

const addUnique = (list: string[], value: string, limit: number) => {
  if (list.length < limit && !list.some(v => v.toLowerCase() === value.toLowerCase())) list.push(value)
}

const windowDays = (amount: string | undefined, unit: string): number => {
  const n = amount ? (/^\d+$/.test(amount) ? Number(amount) : NUMBER_WORDS[amount.toLowerCase()] ?? 1) : 1
  return Math.min(MAX_DAYS, Math.max(1, n * (UNIT_DAYS[unit.toLowerCase()] ?? 1)))
}

const WINDOW_LAST = /(?:^|[^\w])(?:in|within|during|over|for|from)?\s*(?:the\s+)?(?:last|past|previous)\s+(?:(\d+|an?|one|two|three|four|six|twelve)\s+)?(day|week|month|quarter|year)s?(?!\w)/gi
const WINDOW_THIS = /(?:^|[^\w])(?:in|within|during|for)?\s*(?:the\s+)?this\s+(week|month|quarter|year)(?!\w)/gi
const CREATED_WORDS = /(?:^|[^\w])(?:brand[- ]new|newest|newly(?:[- ](?:created|released|launched|started|published))?|new|latest|just\s+(?:released|launched|started|created|published)|(?:recently|newly)\s+(?:created|released|launched|started|published))(?!\w)/gi
const CREATED_VERBS = /(?:^|[^\w])(?:released|launched|created|published|started)(?!\w)/gi
const PUSHED_WORDS = /(?:^|[^\w])(?:actively[- ]maintained|well[- ]maintained|actively[- ](?:developed|updated)|actively|maintained|active|updated|pushed|up[- ]to[- ]date|still\s+(?:maintained|alive|updated|active)|not\s+(?:abandoned|dead|stale|outdated)|alive|recent(?:ly)?(?:\s+(?:updated|pushed|maintained|active))?)(?!\w)/gi
const TRENDING_WORDS = /(?:^|[^\w])(?:trending|rising|buzzing|on\s+the\s+rise|gaining\s+stars)(?!\w)/gi
const GOOD_FIRST_WORDS = /(?:^|[^\w])(?:good[- ]first[- ](?:issues?|contributions?|tasks?|bugs?)|first[- ]contributions?|first[- ]time[- ]contributors?)(?!\w)/gi
const HELP_WANTED_WORDS = /(?:^|[^\w])(?:help[- ]wanted|(?:needs?|needing|looking\s+for|seeking)\s+contributors?|accepting\s+contributions?)(?!\w)/gi
const HIDDEN_WORDS = /(?:^|[^\w])(?:hidden[- ]gems?|underrated|under[- ]the[- ]radar|lesser[- ]known|little[- ]known|undiscovered|overlooked)(?!\w)/gi
const ARCHIVED_NOT = /(?:^|[^\w])(?:not|no|non|without|excluding|exclude|ignoring|ignore)[- ]+archived(?!\w)|(?:^|[^\w])unarchived(?!\w)/gi
const ARCHIVED_ANY = /(?:^|[^\w])(?:including|include|with|incl\.?)\s+archived(?!\w)/gi
const ARCHIVED_ONLY = /(?:^|[^\w])archived(?!\w)/gi

const SORT_WORDS: ReadonlyArray<readonly [SortOption, RegExp]> = [
  ["forks", /(?:^|[^\w])most[- ]forked(?!\w)/gi],
  ["updated", /(?:^|[^\w])(?:most\s+recently\s+updated|recently\s+updated|freshest)(?!\w)/gi],
  ["reliable", /(?:^|[^\w])(?:most\s+reliable|reliable|dependable|trustworthy|production[- ]ready|battle[- ]tested)(?!\w)/gi],
  ["stars", /(?:^|[^\w])(?:most[- ](?:starred|popular)|highest[- ]rated|popular|famous|well[- ]known|top|best|biggest|leading|widely[- ]used)(?!\w)/gi],
]

const cleanWord = (raw: string): string =>
  raw
    .replace(/['’]s$/i, "")
    .replace(/[._'/-]+$/, "")
    .replace(/^[._'/-]+/, "")

/** A word safe to hand to GitHub as a search term: letters, digits and the few marks names use. */
export const isKeyword = (value: string): boolean =>
  /^"[\p{L}\p{N} ._+#'/-]{2,60}"$/u.test(value) || /^[\p{L}\p{N}][\p{L}\p{N}._+#'/-]{0,39}$/u.test(value)

export function parsePrompt(input: string): Plan {
  const plan = emptyPlan()
  const state: State = { rest: ` ${input.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT)} ` }
  let archivedSet = false

  // 1. GitHub's own qualifiers, for people who type them.
  for (const m of extract(state, /(?:^|\s)(?:language|lang):"?([A-Za-z0-9#+.-]{1,30})"?/gi)) {
    const name = LANGUAGE_NAMES.get(m[1].toLowerCase()) ?? m[1]
    if (/^[A-Za-z0-9#+.-]{1,30}$/.test(name)) addUnique(plan.languages, name, MAX_LANGUAGES)
  }
  for (const m of extract(state, /(?:^|\s)licen[sc]e:([A-Za-z0-9.-]{2,20})/gi)) {
    const key = m[1].toLowerCase()
    if (LICENSES.some(l => l.key === key)) plan.license = key
  }
  for (const m of extract(state, /(?:^|\s)(?:org|user|owner):@?([A-Za-z0-9-]{1,39})(?![\w-])/gi)) plan.org = m[1]
  for (const m of extract(state, /(?:^|\s)stars:(>=|<=|>|<)?(\d[\d,]*)(?:\.\.(\d[\d,]*))?/gi)) {
    const a = toCount(m[2])
    if (m[3]) {
      plan.minStars = Math.min(a, toCount(m[3]))
      plan.maxStars = Math.max(a, toCount(m[3]))
    } else if (m[1]?.startsWith("<")) plan.maxStars = a
    else plan.minStars = a || null
  }
  for (const m of extract(state, /(?:^|\s)forks:(?:>=|>)?(\d[\d,]*)/gi)) plan.minForks = toCount(m[1]) || null
  for (const m of extract(state, /(?:^|\s)topic:([A-Za-z0-9-]{1,50})/gi)) addUnique(plan.keywords, m[1], MAX_KEYWORDS)
  for (const m of extract(state, /(?:^|\s)good-first-issues:\S+/gi)) {
    void m
    plan.goodFirst = true
  }
  for (const m of extract(state, /(?:^|\s)help-wanted-issues:\S+/gi)) {
    void m
    plan.helpWanted = true
  }
  // "template" is also an ordinary word ("email template"), so only the qualifier turns this on, never a phrase.
  for (const m of extract(state, /(?:^|\s)(?:template:true|is:template)(?!\S)/gi)) {
    void m
    plan.template = true
  }
  // Any other "word:value" is dropped, so a colon never reaches GitHub from the text.
  extract(state, /(?:^|\s)[A-Za-z-]{2,20}:\S+/g)

  // 2. Quoted phrases stay whole.
  for (const m of extract(state, /"([^"]{2,60})"/g)) {
    const phrase = m[1].trim()
    if (/^[\p{L}\p{N} ._+#'/-]{2,60}$/u.test(phrase)) addUnique(plan.keywords, `"${phrase}"`, MAX_KEYWORDS)
  }

  // 3. Owner: "@vercel", or "by vercel" when the next word is a name and not a manner ("by hand").
  for (const m of extract(state, /(?:^|\s)@([A-Za-z0-9][A-Za-z0-9-]{0,38})(?![\w-])/g)) plan.org = plan.org ?? m[1]
  const NOT_AN_OWNER = new Set(["hand", "default", "design", "myself", "yourself", "itself", "the", "a", "an", "me", "you", "us", "them", "it", "using", "step", "steps", "example", "one", "scratch", "far", "now", "day", "week", "month", "year", "stars", "forks", "language", "topic", "license"])
  // "sort by stars", "powered by Rust" and the like are not owners.
  const NOT_BEFORE_BY = new Set(["sort", "sorted", "order", "ordered", "rank", "ranked", "filter", "filtered", "group", "grouped", "powered", "driven", "based", "followed", "inspired", "backed", "supported", "sponsored", "divided", "measured", "step", "side", "close", "stand", "go", "come", "drop", "stop"])
  const OWNER_VERBS = new Set(["made", "built", "created", "maintained", "owned", "published", "developed", "authored", "written"])
  state.rest = state.rest.replace(/(?:^|\s)(?:([A-Za-z]+)\s+)?by\s+([A-Za-z][A-Za-z0-9-]{1,38})(?![\w-])/gi, (whole: string, prev: string | undefined, name: string) => {
    if (NOT_AN_OWNER.has(name.toLowerCase()) || (prev && NOT_BEFORE_BY.has(prev.toLowerCase()))) return whole
    plan.org = plan.org ?? name
    // "maintained by google" names the owner; the verb is not a request for recent activity.
    return prev && !OWNER_VERBS.has(prev.toLowerCase()) ? ` ${prev} ` : " "
  })

  // 4. Counts.
  const stars = readCounts(state, STAR_RE)
  plan.minStars = stars.min ?? plan.minStars
  plan.maxStars = stars.max ?? plan.maxStars
  plan.minForks = readCounts(state, FORK_RE).min ?? plan.minForks
  for (const m of extract(state, GOOD_FIRST_WORDS)) {
    void m
    plan.goodFirst = true
  }
  for (const m of extract(state, HELP_WANTED_WORDS)) {
    void m
    plan.helpWanted = true
  }
  for (const m of extract(state, HIDDEN_WORDS)) {
    void m
    plan.minStars = plan.minStars ?? 50
    plan.maxStars = plan.maxStars ?? 2000
    plan.sort = plan.sort ?? "reliable"
  }

  // 5. Licenses and languages.
  for (const [key, re] of LICENSE_WORDS) if (extract(state, re).length) plan.license = plan.license ?? key
  for (const [name, re] of LANGUAGE_WORDS) if (extract(state, re).length) addUnique(plan.languages, name, MAX_LANGUAGES)

  // 6. Time: a window ("this month", "last 3 months") and what it is about (created, or pushed to).
  let window: number | null = null
  for (const m of extract(state, WINDOW_LAST)) window = windowDays(m[1], m[2])
  for (const m of extract(state, WINDOW_THIS)) window = windowDays(undefined, m[1])
  const wantsNew = extract(state, CREATED_WORDS).length > 0
  const wantsTrending = extract(state, TRENDING_WORDS).length > 0
  // Sorts are read before the activity words, so "recently updated" is taken as an order and not as a filter.
  for (const [sort, re] of SORT_WORDS) {
    if (extract(state, re).length) plan.sort = plan.sort ?? sort
  }
  const wantsPushed = extract(state, PUSHED_WORDS).length > 0 || wantsTrending || plan.sort === "updated"
  const createdByVerb = window !== null && !wantsNew && extract(state, CREATED_VERBS).length > 0
  if (wantsNew || createdByVerb) plan.createdDays = window ?? 90
  if (wantsPushed) plan.pushedDays = wantsNew || createdByVerb ? 30 : window ?? 30
  else if (window !== null && plan.createdDays === null) plan.pushedDays = window
  if (wantsTrending) plan.sort = plan.sort ?? "stars"

  // 7. Archived. Hidden unless the text asks for them: an archived project gets no more fixes.
  if (extract(state, ARCHIVED_NOT).length) {
    plan.archived = "hide"
    archivedSet = true
  }
  if (extract(state, ARCHIVED_ANY).length) {
    plan.archived = null
    archivedSet = true
  }
  if (!archivedSet && extract(state, ARCHIVED_ONLY).length) {
    plan.archived = "only"
    archivedSet = true
  }
  if (!archivedSet) plan.archived = "hide"

  // 8. What is left is the subject. Fixed phrases first, then word by word.
  state.rest = state.rest
    .replace(/\bopen[- ]?source\b|\bfoss\b|\bfree\s+(?:and|&)\s+open\b/gi, " ")
    .replace(/\bself[\s-]+hosted\b/gi, "self-hosted")
    .replace(/\balternatives\b/gi, "alternative")
    .replace(/\bvs[\s-]?code\b|\bvisual\s+studio\s+code\b/gi, "vscode")
  for (const token of state.rest.match(/[\p{L}\p{N}][\p{L}\p{N}._+#'’/-]*/gu) ?? []) {
    const word = cleanWord(token)
    const lower = word.toLowerCase()
    if (word.length < 2 || /^\d+$/.test(word) || STOP.has(lower)) continue
    if (!isKeyword(word)) continue
    addUnique(plan.keywords, word, MAX_KEYWORDS)
  }
  return plan
}

// ─── Showing a plan ─────────────────────────────────────────────────────────

export interface Part {
  /** Stable name used to take the part out again. */
  id: string
  kind: "keyword" | "language" | "license" | "owner" | "stars" | "forks" | "pushed" | "created" | "archived" | "goodFirst" | "helpWanted" | "template"
  /** Small caption in front of the value, empty for plain words. */
  key: string
  label: string
}

const NUMBER = new Intl.NumberFormat("en")
const grouped = (n: number) => NUMBER.format(n)
export function daysLabel(days: number): string {
  if (days === 365) return "Within a year"
  if (days === 180) return "Within 6 months"
  return `Within ${days} days`
}

export function planParts(plan: Plan): Part[] {
  const parts: Part[] = []
  for (const word of plan.keywords) parts.push({ id: `kw:${word.toLowerCase()}`, kind: "keyword", key: "", label: word })
  for (const name of plan.languages) parts.push({ id: `lang:${name}`, kind: "language", key: "Language", label: name })
  if (plan.license) parts.push({ id: "license", kind: "license", key: "License", label: licenseLabel(plan.license) })
  if (plan.org) parts.push({ id: "owner", kind: "owner", key: "By", label: plan.org })
  if (plan.minStars !== null || plan.maxStars !== null) {
    const label =
      plan.minStars !== null && plan.maxStars !== null
        ? `${grouped(plan.minStars)} to ${grouped(plan.maxStars)}`
        : plan.minStars !== null
          ? `${grouped(plan.minStars)} or more`
          : `Up to ${grouped(plan.maxStars ?? 0)}`
    parts.push({ id: "stars", kind: "stars", key: "Stars", label })
  }
  if (plan.minForks !== null) parts.push({ id: "forks", kind: "forks", key: "Forks", label: `${grouped(plan.minForks)} or more` })
  if (plan.pushedDays !== null) parts.push({ id: "pushed", kind: "pushed", key: "Updated", label: daysLabel(plan.pushedDays) })
  if (plan.createdDays !== null) parts.push({ id: "created", kind: "created", key: "Created", label: daysLabel(plan.createdDays) })
  if (plan.goodFirst) parts.push({ id: "goodFirst", kind: "goodFirst", key: "", label: "Good first issues" })
  if (plan.helpWanted) parts.push({ id: "helpWanted", kind: "helpWanted", key: "", label: "Help wanted" })
  if (plan.template) parts.push({ id: "template", kind: "template", key: "", label: "Templates" })
  if (plan.archived) parts.push({ id: "archived", kind: "archived", key: "", label: plan.archived === "hide" ? "Not archived" : "Archived only" })
  return parts
}

export function removePart(plan: Plan, id: string): Plan {
  const next: Plan = { ...plan, keywords: [...plan.keywords], languages: [...plan.languages] }
  if (id.startsWith("kw:")) next.keywords = plan.keywords.filter(w => `kw:${w.toLowerCase()}` !== id)
  else if (id.startsWith("lang:")) next.languages = plan.languages.filter(l => `lang:${l}` !== id)
  else if (id === "license") next.license = null
  else if (id === "owner") next.org = null
  else if (id === "stars") {
    next.minStars = null
    next.maxStars = null
  } else if (id === "forks") next.minForks = null
  else if (id === "pushed") next.pushedDays = null
  else if (id === "created") next.createdDays = null
  else if (id === "archived") next.archived = null
  else if (id === "goodFirst") next.goodFirst = false
  else if (id === "helpWanted") next.helpWanted = false
  else if (id === "template") next.template = false
  return next
}

/** True when there is something to ask GitHub for. "Not archived" alone is not a search. */
export function isSearchable(plan: Plan): boolean {
  return (
    plan.keywords.length > 0 ||
    plan.languages.length > 0 ||
    plan.org !== null ||
    plan.minStars !== null ||
    plan.maxStars !== null ||
    plan.minForks !== null ||
    plan.pushedDays !== null ||
    plan.createdDays !== null ||
    plan.goodFirst ||
    plan.helpWanted ||
    plan.template
  )
}

// ─── Asking GitHub ──────────────────────────────────────────────────────────

/** The words kept when nothing matched all of them: describing words go, then the longest (most specific) words stay. */
export function relaxKeywords(keywords: string[]): string[] {
  const hard = keywords.filter(w => !SOFT.has(w.toLowerCase()))
  const pool = hard.length > 0 ? hard : keywords
  if (pool.length <= 3) return pool
  const keep = new Set(
    pool
      .map((word, index) => ({ word, index }))
      .sort((a, b) => b.word.length - a.word.length || a.index - b.index)
      .slice(0, 3)
      .map(item => item.index),
  )
  return pool.filter((_, index) => keep.has(index))
}

const isoDay = (now: number, daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString().slice(0, 10)

export interface GithubSearch {
  /** The `q` value. */
  q: string
  /** GitHub's own order, or null for best match. */
  sort: "stars" | "forks" | "updated" | null
  /** The words that were actually searched for. */
  words: string[]
  /** Whether README files were searched as well. */
  readme: boolean
}

/**
 * Level 0 looks for every word in names, descriptions and topics, which is what GitHub does when `in:` is left out.
 * Level 1 is the wider try for when level 0 found next to nothing: fewer words, and README files are searched too.
 */
export function buildGithubSearch(plan: Plan, level: 0 | 1, now = Date.now()): GithubSearch {
  const words = level === 0 ? plan.keywords : relaxKeywords(plan.keywords)
  const qualifiers: string[] = []
  if (plan.languages.length === 1) qualifiers.push(`language:${/\s/.test(plan.languages[0]) ? `"${plan.languages[0]}"` : plan.languages[0]}`)
  else if (plan.languages.length > 1) qualifiers.push(`(${plan.languages.map(l => `language:${/\s/.test(l) ? `"${l}"` : l}`).join(" OR ")})`)
  if (plan.license) qualifiers.push(`license:${plan.license}`)
  if (plan.org) qualifiers.push(`user:${plan.org}`)
  if (plan.minStars !== null && plan.maxStars !== null) qualifiers.push(`stars:${plan.minStars}..${plan.maxStars}`)
  else if (plan.minStars !== null) qualifiers.push(`stars:>=${plan.minStars}`)
  else if (plan.maxStars !== null) qualifiers.push(`stars:<=${plan.maxStars}`)
  if (plan.minForks !== null) qualifiers.push(`forks:>=${plan.minForks}`)
  if (plan.pushedDays !== null) qualifiers.push(`pushed:>=${isoDay(now, plan.pushedDays)}`)
  if (plan.createdDays !== null) qualifiers.push(`created:>=${isoDay(now, plan.createdDays)}`)
  if (plan.archived) qualifiers.push(`archived:${plan.archived === "only"}`)
  if (plan.goodFirst) qualifiers.push("good-first-issues:>0")
  if (plan.helpWanted) qualifiers.push("help-wanted-issues:>0")
  if (plan.template) qualifiers.push("template:true")
  const readme = level === 1 && words.length > 0
  if (readme) qualifiers.push("in:name,description,topics,readme")

  // The search string must stay under GitHub's limit: drop words from the end until it fits.
  const kept = [...words]
  const build = () => [...kept, ...qualifiers].join(" ")
  while (kept.length > 1 && build().length > MAX_QUERY) kept.pop()

  let sort: GithubSearch["sort"] = plan.sort === "stars" || plan.sort === "forks" || plan.sort === "updated" ? plan.sort : null
  // With no words there is no relevance to sort by, so the most starred come first.
  if (kept.length === 0 && sort === null) sort = "stars"
  return { q: build().slice(0, MAX_QUERY), sort, words: kept, readme }
}

// ─── Address and request parameters ─────────────────────────────────────────

interface ParamSource {
  get(name: string): string | null
  getAll(name: string): string[]
}

const intIn = (value: string | null, min: number, max: number): number | null => {
  if (value === null || !/^\d{1,8}$/.test(value)) return null
  const n = Number(value)
  return n >= min && n <= max ? n : null
}

/** Reads a plan from request or address parameters, keeping only values that pass the same checks as the text does. */
export function planFromParams(source: ParamSource): Plan {
  const plan = emptyPlan()
  for (const word of source.getAll("kw")) {
    const w = word.trim()
    if (isKeyword(w)) addUnique(plan.keywords, w, MAX_KEYWORDS)
  }
  for (const name of source.getAll("language")) {
    const n = name.trim()
    if (/^[A-Za-z0-9#+.\- ]{1,30}$/.test(n)) addUnique(plan.languages, n, MAX_LANGUAGES)
  }
  const license = source.get("license")
  if (license && LICENSES.some(l => l.key === license)) plan.license = license
  const org = source.get("org")
  if (org && /^[A-Za-z0-9-]{1,39}$/.test(org)) plan.org = org
  plan.minStars = intIn(source.get("minStars"), 1, MAX_COUNT)
  plan.maxStars = intIn(source.get("maxStars"), 0, MAX_COUNT)
  plan.minForks = intIn(source.get("minForks"), 1, MAX_COUNT)
  plan.pushedDays = intIn(source.get("pushed"), 1, MAX_DAYS)
  plan.createdDays = intIn(source.get("created"), 1, MAX_DAYS)
  const archived = source.get("archived")
  plan.archived = archived === "hide" || archived === "only" ? archived : null
  plan.goodFirst = source.get("goodFirst") === "1"
  plan.helpWanted = source.get("helpWanted") === "1"
  plan.template = source.get("template") === "1"
  const sort = source.get("sort")
  plan.sort = sort && (SORTS as ReadonlyArray<string>).includes(sort) ? (sort as SortOption) : null
  return plan
}

export function planToParams(plan: Plan): URLSearchParams {
  const p = new URLSearchParams()
  for (const word of plan.keywords) p.append("kw", word)
  for (const name of plan.languages) p.append("language", name)
  if (plan.license) p.set("license", plan.license)
  if (plan.org) p.set("org", plan.org)
  if (plan.minStars !== null) p.set("minStars", String(plan.minStars))
  if (plan.maxStars !== null) p.set("maxStars", String(plan.maxStars))
  if (plan.minForks !== null) p.set("minForks", String(plan.minForks))
  if (plan.pushedDays !== null) p.set("pushed", String(plan.pushedDays))
  if (plan.createdDays !== null) p.set("created", String(plan.createdDays))
  if (plan.archived) p.set("archived", plan.archived)
  if (plan.goodFirst) p.set("goodFirst", "1")
  if (plan.helpWanted) p.set("helpWanted", "1")
  if (plan.template) p.set("template", "1")
  if (plan.sort) p.set("sort", plan.sort)
  return p
}
