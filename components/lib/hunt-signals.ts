/**
 * Two signals the Hunt page shows beside every issue. Both come from what GitHub itself reports, and neither is a score
 * made up for the page:
 *  - the merge record of the repository: how its recent pull requests from outside contributors ended, and
 *  - the bounty an issue says it carries.
 * Pure functions with no imports, so the issues route (server) and the Hunt page (browser) share one copy.
 */

// ── Merge record ─────────────────────────────────────────────────────────────

export type Odds = "high" | "medium" | "low"

export interface MergeRecord {
  /** Closed pull requests from people outside the team in the sample: merged, plus closed without merging. */
  sample: number
  merged: number
  /** null until the sample reaches MIN_SAMPLE. Below that a rate would say nothing, so none is given. */
  odds: Odds | null
  /** Median hours from opening to merge, over the merged ones. null when none were merged. */
  medianHours: number | null
  /** The newest STRIP_MAX of those pull requests, oldest first. "m" was merged, "c" was closed without merging. */
  strip: ("m" | "c")[]
}

/** Fewer outside pull requests than this is too little history to judge a repository by. */
export const MIN_SAMPLE = 6
export const STRIP_MAX = 12
/** Share of outside pull requests that were merged. At or above `high` is High, at or above `medium` is Medium, anything lower is Low. */
export const ODDS_CUTOFFS = { high: 0.6, medium: 0.3 } as const

export const ODDS_LABEL: Record<Odds, string> = { high: "High", medium: "Medium", low: "Low" }

export function oddsOf(sample: number, merged: number): Odds | null {
  if (sample < MIN_SAMPLE) return null
  const rate = merged / sample
  return rate >= ODDS_CUTOFFS.high ? "high" : rate >= ODDS_CUTOFFS.medium ? "medium" : "low"
}

/** Merged share, or null while there is too little history. Used to sort. */
export const rateOf = (record: MergeRecord | null | undefined): number | null =>
  record && record.odds !== null && record.sample > 0 ? record.merged / record.sample : null

/** Rebuilds a record from the raw numbers a cache stores. The label is worked out again each time, so changing the cut-offs needs no migration. */
export function recordFrom(sample: number, merged: number, medianHours: number | null, strip: string | null | undefined): MergeRecord {
  return {
    sample,
    merged,
    odds: oddsOf(sample, merged),
    medianHours,
    strip: [...(strip ?? "")].filter((c): c is "m" | "c" => c === "m" || c === "c").slice(-STRIP_MAX),
  }
}

interface PullLike {
  created_at?: string
  merged_at?: string | null
  author_association?: string
  user?: { type?: string } | null
}

/** Outside means not on the team, as GitHub reports it for each pull request, and not a bot. */
const TEAM = new Set(["OWNER", "MEMBER", "COLLABORATOR"])

/** Takes the closed pull requests of a repository, newest first, as GitHub's list endpoint returns them. */
export function summarizePulls(pulls: readonly PullLike[]): MergeRecord {
  // A pull request that carries no association is skipped rather than guessed at: counting a maintainer's PR as an outsider's would flatter the repo.
  const outside = pulls.filter((pr) => pr.user != null && pr.user.type !== "Bot" && typeof pr.author_association === "string" && !TEAM.has(pr.author_association))
  const merged = outside.filter((pr) => !!pr.merged_at)
  const waits = merged
    .map((pr) => (new Date(pr.merged_at as string).getTime() - new Date(pr.created_at ?? "").getTime()) / 3_600_000)
    .filter((hours) => Number.isFinite(hours) && hours >= 0)
    .sort((a, b) => a - b)
  const mid = Math.floor(waits.length / 2)
  const median = waits.length === 0 ? null : waits.length % 2 ? waits[mid] : (waits[mid - 1] + waits[mid]) / 2
  const strip = outside
    .slice(0, STRIP_MAX)
    .reverse()
    .map((pr) => (pr.merged_at ? "m" : "c"))
    .join("")
  return recordFrom(outside.length, merged.length, median === null ? null : Math.round(median * 10) / 10, strip)
}

export function describeWait(hours: number): string {
  if (hours < 1) return "under an hour"
  if (hours < 24) {
    const h = Math.round(hours)
    return `${h} hour${h === 1 ? "" : "s"}`
  }
  if (hours < 24 * 14) {
    const d = Math.round(hours / 24)
    return `${d} day${d === 1 ? "" : "s"}`
  }
  const w = Math.round(hours / 168)
  return `${w} week${w === 1 ? "" : "s"}`
}

/** The one sentence that says what the record is made of. Used for the tooltip, the screen-reader text and the guide. */
export function mergeTip(record: MergeRecord): string {
  if (record.odds === null) {
    return record.sample === 0
      ? "No recent pull requests from outside contributors, so there is no track record to judge."
      : `Only ${record.sample} recent pull request${record.sample === 1 ? "" : "s"} from outside contributors, too few to judge the odds of a merge.`
  }
  const wait = record.medianHours === null ? "" : ` Median time to merge: ${describeWait(record.medianHours)}.`
  return `${record.merged} of the last ${record.sample} pull requests from outside contributors were merged.${wait}`
}

// ── Bounty ───────────────────────────────────────────────────────────────────

export interface Bounty {
  /** The amount as the issue writes it, for example "$250" or "250 USDC". null when it is marked as a bounty but names no amount. */
  amount: string | null
  /** The same figure as a number, for sorting. */
  value: number | null
  /** The platform, when the text names one. */
  via: string | null
}

/** The word that makes a nearby amount a bounty. "Reward" alone is left out: it is a common feature name ("rewards page"). */
const WORD = /bount(?:y|ies)|💎|💰|\brewarded\b|\brewards?\s*:/i
const LABEL_WORD = /bount|💎|💰|\brewarded\b/i
const TITLE_WORD = /\bbount(?:y|ies)\b|💎|💰/i

const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?`
const AMOUNT = new RegExp(
  String.raw`(US\$|\$|€|£)\s?(${NUM})\s?([kK])?(?!\w)|(?<![\w.$€£])(${NUM})\s?([kK])?\s?(USDC|USDT|USD|EUR|GBP|DAI)(?!\w)`,
  "g"
)
/** A figure above this is not a bounty someone wrote down; it is something else (a funding round, a count). */
const MAX_AMOUNT = 100_000

const PLATFORMS: [RegExp, string][] = [
  [/algora/i, "Algora"],
  [/issuehunt/i, "IssueHunt"],
  [/bountysource/i, "Bountysource"],
  [/gitcoin/i, "Gitcoin"],
  [/polar\.sh/i, "Polar"],
  [/opire/i, "Opire"],
]

interface Hit {
  shown: string
  value: number
  index: number
  length: number
}

function amountsIn(text: string): Hit[] {
  const hits: Hit[] = []
  for (const m of text.matchAll(AMOUNT)) {
    const raw = (m[2] ?? m[4] ?? "").replace(/,/g, "")
    const value = Number(raw) * (m[3] || m[5] ? 1000 : 1)
    if (!Number.isFinite(value) || value < 1 || value > MAX_AMOUNT) continue
    const figure = value.toLocaleString("en-US", { maximumFractionDigits: 2 })
    const symbol = m[1] ? (m[1] === "US$" ? "$" : m[1]) : null
    hits.push({ shown: symbol ? `${symbol}${figure}` : `${figure} ${(m[6] ?? "").toUpperCase()}`, value, index: m.index ?? 0, length: m[0].length })
  }
  return hits
}

/**
 * Reads the bounty an issue says it carries. An amount is shown only when the text states one: in a label, in the title of a
 * bounty, or in the description right beside the word "bounty". An issue that is marked as a bounty without an amount still
 * returns a Bounty, with `amount: null`, and the page says so. Anything else returns null.
 */
export function bountyOf(issue: { title: string; body?: string | null; labels?: readonly { name: string }[] }): Bounty | null {
  const labels = (issue.labels ?? []).map((label) => label.name)
  const title = issue.title ?? ""
  const body = typeof issue.body === "string" ? issue.body : ""
  const marked = labels.some((name) => LABEL_WORD.test(name)) || TITLE_WORD.test(title)

  let found: Hit | null = null
  // 1. A label that carries an amount: "bounty: $150", or a label that is only an amount, "$50".
  for (const name of labels) {
    if (!LABEL_WORD.test(name) && !/^\s*(?:US\$|[$€£])\s?\d/.test(name)) continue
    found = amountsIn(name)[0] ?? null
    if (found) break
  }
  // 2. The title of a bounty: "[Bounty $200] Fix the parser".
  if (!found && TITLE_WORD.test(title)) found = amountsIn(title)[0] ?? null
  // 3. The description, only when the word bounty sits right beside the amount.
  if (!found) {
    for (const hit of amountsIn(body)) {
      if (WORD.test(body.slice(Math.max(0, hit.index - 80), hit.index + hit.length + 80))) {
        found = hit
        break
      }
    }
  }
  if (!found && !marked) return null

  const text = `${labels.join(" ")} ${body}`
  const via = PLATFORMS.find(([re]) => re.test(text))?.[1] ?? null
  return { amount: found?.shown ?? null, value: found?.value ?? null, via }
}

// ── Claiming a bounty ────────────────────────────────────────────────────────

export interface ClaimGuide {
  /** The platform the steps are for. null for the general steps, used when the platform is unknown or has none of its own here. */
  platform: string | null
  /** In order. A command is written between backticks, so the page can set it as code. */
  steps: string[]
  /** How and when the money moves, as far as the platform's own docs say. */
  payout: string
  /** The platform's own docs, where the steps come from. */
  docs: { label: string; href: string } | null
}

const CHECK_FIRST = "Check that nobody else has it: the assignee, the comments and any linked pull request."

/**
 * What a contributor does to claim a bounty. Algora, Opire and Polar have their own steps, because their docs say them in
 * writing (the links are in `docs`). Every other bounty gets the general steps and a pointer to its own listing, since the
 * claim step differs from platform to platform and guessing it would send people the wrong way.
 */
export function claimGuide(via: string | null, issueNumber: number | null): ClaimGuide {
  const ref = `#${issueNumber ?? "N"}`
  if (via === "Algora") {
    return {
      platform: via,
      steps: [
        CHECK_FIRST,
        `Comment \`/attempt ${ref}\` on the issue to say you have started on it.`,
        "Fix it and open a pull request.",
        `Put \`/claim ${ref}\` in the pull request description.`,
      ],
      payout: "A maintainer opens your claim on their Algora page and rewards it through Stripe. The docs give no payout time.",
      docs: { label: "Algora commands", href: "https://docs.algora.io/commands" },
    }
  }
  if (via === "Opire") {
    return {
      platform: via,
      steps: [
        CHECK_FIRST,
        "Post `/try` as a new comment on the issue. It only works in repositories where OpireBot is installed.",
        "Fix it and open a pull request.",
        `Put \`/claim ${ref}\` in the description when you create the pull request, or post it as a new comment on it. Editing the description later does not trigger it.`,
      ],
      payout: "Each creator reviews your pull request and pays their own part. Claiming never pays automatically.",
      docs: { label: "Opire commands", href: "https://docs.opire.dev/overview/commands" },
    }
  }
  if (via === "Polar") {
    return {
      platform: via,
      steps: [
        CHECK_FIRST,
        `Fix it and open a pull request that references the issue, for example \`Fixes ${ref}\`.`,
        "When the issue is closed, the maintainer marks it completed. Polar suggests contributors from the merged pull requests linked to it.",
        "The maintainer confirms the split and notifies the contributors with a GitHub comment.",
      ],
      payout: "Funds wait 7 days while Polar reviews the transfers. The docs do not say how a contributor receives a share, so ask the maintainer.",
      docs: { label: "Polar docs", href: "https://docs.polar.sh/issue-funding/workflow" },
    }
  }
  return {
    platform: via,
    steps: [
      CHECK_FIRST,
      via ? `Open the ${via} listing the issue links to and read its claim step.` : "Read the bounty comment or the listing it links to. Each platform has its own claim step.",
      `Fix it and open a pull request that references the issue, for example \`Fixes ${ref}\`.`,
      "Do the claim step the listing asks for: a command in the pull request, or a button on the platform.",
    ],
    payout: "Payment is up to the maintainer and the platform. OSHunt cannot see the terms.",
    docs: null,
  }
}