// What a Bookmarks row shows, read out of a saved snapshot, plus the few helpers the page needs.
//
// A snapshot is whatever the card held when it was saved: Discovery's Repo (camelCase) or Trending's GitHub repo with its
// blurb (camelCase or GitHub's snake_case). So every field is read under both spellings, nothing is assumed to exist, and
// anything that ends up in an href or src is checked first.
//
// Suggested location: components/lib/bookmarks/repoView.ts

import type { BookmarkRecord } from "@/components/types/bookmarks"

type Obj = Record<string, unknown>

/** Longest note a bookmark can carry. */
export const NOTE_MAX = 280

export type SavedFrom = "discovery" | "trending"

export interface RepoBlurb {
  tagline: string
  whatItDoes: string
  whyDevsLoveIt: string[]
  standoutFeature: string
  idealFor: string
}

export interface RepoFacts {
  fullName: string
  owner: string
  avatar: string | null
  description: string | null
  language: string | null
  topics: string[]
  stars: number | null
  forks: number | null
  openIssues: number | null
  license: string | null
  pushedAt: string | null
  homepage: string | null
  archived: boolean
  /** Discovery's reliability score (0-100) as it was when saved. */
  score: number | null
  blurb: RepoBlurb | null
  savedFrom: SavedFrom | null
  note: string
}

const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value)

function text(source: Obj, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === "string" && value.trim() !== "") return value.trim()
  }
  return null
}

function count(source: Obj, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value
  }
  return null
}

function strings(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const item of value) {
    if (typeof item === "string" && item.trim() !== "") out.push(item.trim())
    if (out.length === max) break
  }
  return out
}

/** Only https links are ever put in an href or src from a snapshot. */
function https(value: string | null): string | null {
  return value !== null && /^https:\/\//i.test(value) ? value : null
}

const REPO_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

function nameFromUrl(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean)
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null
  } catch {
    return null
  }
}

function blurbOf(value: unknown): RepoBlurb | null {
  if (!isObj(value)) return null
  const blurb: RepoBlurb = {
    tagline: text(value, ["tagline"]) ?? "",
    whatItDoes: text(value, ["whatItDoes"]) ?? "",
    whyDevsLoveIt: strings(value.whyDevsLoveIt, 4),
    standoutFeature: text(value, ["standoutFeature"]) ?? "",
    idealFor: text(value, ["idealFor"]) ?? "",
  }
  const empty = !blurb.tagline && !blurb.whatItDoes && blurb.whyDevsLoveIt.length === 0 && !blurb.standoutFeature && !blurb.idealFor
  return empty ? null : blurb
}

export function noteOf(snapshot: Obj): string {
  return typeof snapshot.note === "string" ? snapshot.note.slice(0, NOTE_MAX) : ""
}

/** Where the repo was saved from. Older bookmarks have no tag, so the shape of the snapshot decides. */
export function savedFromOf(snapshot: Obj): SavedFrom | null {
  if (snapshot.savedFrom === "discovery" || snapshot.savedFrom === "trending") return snapshot.savedFrom
  if (typeof snapshot.reliabilityScore === "number") return "discovery"
  if (isObj(snapshot.blurb)) return "trending"
  return null
}

export function describeRepo(record: BookmarkRecord): RepoFacts {
  const s = record.snapshot
  const ownerObj = isObj(s.owner) ? s.owner : null
  const ownerName = typeof s.owner === "string" ? s.owner.trim() : ownerObj ? text(ownerObj, ["login", "name"]) : null
  const bare = text(s, ["name"])
  const fullName =
    text(s, ["fullName", "full_name", "nameWithOwner"]) ??
    (ownerName && bare ? `${ownerName}/${bare}` : null) ??
    nameFromUrl(record.url) ??
    record.title
  const license = text(s, ["license"]) ?? (isObj(s.license) ? text(s.license, ["spdx_id", "name"]) : null)
  const score = typeof s.reliabilityScore === "number" && Number.isFinite(s.reliabilityScore) ? Math.max(0, Math.min(100, Math.round(s.reliabilityScore))) : null
  const description = text(s, ["description"])

  return {
    fullName,
    owner: ownerName || fullName.split("/")[0] || "",
    avatar: https(text(s, ["ownerAvatar", "owner_avatar", "avatarUrl", "avatar_url"]) ?? (ownerObj ? text(ownerObj, ["avatar_url", "avatarUrl"]) : null)),
    description: description ? description.slice(0, 400) : null,
    language: text(s, ["language"]),
    topics: strings(s.topics, 6),
    stars: count(s, ["stars", "stargazers_count", "stargazersCount"]),
    forks: count(s, ["forks", "forks_count", "forksCount"]),
    openIssues: count(s, ["openIssues", "open_issues_count", "open_issues"]),
    license: license && license !== "NOASSERTION" ? license : null,
    pushedAt: text(s, ["pushedAt", "pushed_at", "updatedAt", "updated_at"]),
    homepage: https(text(s, ["homepage"])),
    archived: s.archived === true,
    score,
    blurb: blurbOf(s.blurb),
    savedFrom: savedFromOf(s),
    note: noteOf(s),
  }
}

/** The Discovery details panel for a repo, with a way back to Bookmarks. Null when the name is not a plain owner/name. */
export function detailsHref(fullName: string): string | null {
  return REPO_NAME.test(fullName) ? `/discovery?repo=${encodeURIComponent(fullName)}&from=bookmarks` : null
}

/** The GitLense briefing for a repo or an issue URL. */
export function gitlenseHref(url: string): string {
  return `/gitlense?url=${encodeURIComponent(url)}`
}

/** A short plain-text excerpt of an issue body: code, images, HTML and Markdown syntax removed. */
export function plainExcerpt(source: string, max = 220): string {
  const plain = source
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^[#>\-*+\s]+/gm, "")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
  return plain.length > max ? `${plain.slice(0, max).replace(/\s+\S*$/, "")}…` : plain
}

export function issueBodyOf(snapshot: Obj): string {
  const body = text(snapshot, ["body", "bodyText", "description"])
  return body ? plainExcerpt(body) : ""
}

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim()

/** The repos as a Markdown list, ready to paste into a README or a planning note. */
export function markdownList(records: readonly BookmarkRecord[]): string {
  return records
    .map(record => {
      const facts = describeRepo(record)
      const line = `- [${facts.fullName}](${record.url})${facts.description ? ` - ${oneLine(facts.description)}` : ""}`
      return facts.note ? `${line}\n  - Saved for: ${oneLine(facts.note)}` : line
    })
    .join("\n")
}