import type { BookmarkRecord } from "@/components/types/bookmarks"
import type { RepoBlurb } from "@/components/lib/repo-types"

export const NOTE_MAX = 500

export type SavedFrom = "discovery" | "trending"

export interface RepoFacts {
  fullName: string
  owner: string
  avatar: string | null
  description: string | null
  homepage: string | null
  language: string | null
  license: string | null
  topics: string[]
  stars: number | null
  forks: number | null
  pushedAt: string | null
  archived: boolean
  score: number | null
  savedFrom: SavedFrom | null
  blurb: RepoBlurb | null
}

type Obj = Record<string, unknown>

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function str(obj: Obj, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return null
}

function num(obj: Obj, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === "number" && Number.isFinite(value)) return value
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value)
  }
  return null
}

function repoFromUrl(url: string): { fullName: string; owner: string } {
  try {
    const parsed = new URL(url)
    const parts = parsed.pathname.split("/").filter(Boolean)
    if (parts.length >= 2) {
      const owner = parts[0]
      const name = parts[1].replace(/\.git$/i, "")
      return { fullName: `${owner}/${name}`, owner }
    }
  } catch {
    // Fall through to an empty result.
  }
  return { fullName: "", owner: "" }
}

function blurbOf(snapshot: Obj): RepoBlurb | null {
  const value = isObj(snapshot.blurb) ? snapshot.blurb : null
  if (!value) return null

  const why = Array.isArray(value.whyDevsLoveIt)
    ? value.whyDevsLoveIt.filter((item): item is string => typeof item === "string")
    : []

  const tagline = str(value, ["tagline"])
  const whatItDoes = str(value, ["whatItDoes"])
  const standoutFeature = str(value, ["standoutFeature"])
  const idealFor = str(value, ["idealFor"])

  if (!tagline && !whatItDoes && !standoutFeature && !idealFor && why.length === 0) return null

  return {
    tagline: tagline ?? "",
    whatItDoes: whatItDoes ?? "",
    whyDevsLoveIt: why,
    standoutFeature: standoutFeature ?? "",
    idealFor: idealFor ?? "",
  }
}

export function describeRepo(record: BookmarkRecord): RepoFacts {
  const snapshot = record.snapshot
  const ownerObject = isObj(snapshot.owner) ? snapshot.owner : null

  const owner =
    str(snapshot, ["ownerLogin", "owner_login"]) ??
    (typeof snapshot.owner === "string" ? snapshot.owner : null) ??
    (ownerObject ? str(ownerObject, ["login", "name"]) : null) ??

    repoFromUrl(record.url).owner

  const fullName =
    str(snapshot, ["fullName", "full_name", "nameWithOwner"]) ??
    (typeof snapshot.name === "string" && owner ? `${owner}/${snapshot.name}` : null) ??
    repoFromUrl(record.url).fullName

  const avatar =
    str(snapshot, ["ownerAvatar", "owner_avatar", "avatarUrl", "avatar_url"]) ??
    (ownerObject ? str(ownerObject, ["avatarUrl", "avatar_url"]) : null)

  const rawTopics = snapshot.topics
  const topics = Array.isArray(rawTopics)
    ? rawTopics.filter((topic): topic is string => typeof topic === "string" && topic.trim().length > 0)
    : []

  const licenseValue = snapshot.license
  const license = typeof licenseValue === "string"
    ? licenseValue
    : isObj(licenseValue)
      ? str(licenseValue, ["spdx_id", "spdxId", "name"])
      : null

  const savedRaw = str(snapshot, ["savedFrom", "saved_from"])
  const savedFrom: SavedFrom | null = savedRaw === "discovery" || savedRaw === "trending" ? savedRaw : null

  return {
    fullName: fullName || record.title || record.url,
    owner,
    avatar,
    description: str(snapshot, ["description"]),
    homepage: str(snapshot, ["homepage", "homepageUrl", "homepage_url"]),
    language: str(snapshot, ["language", "primaryLanguage"]),
    license,
    topics,
    stars: num(snapshot, ["stars", "stargazers_count", "stargazersCount"]),
    forks: num(snapshot, ["forks", "forks_count", "forksCount"]),
    pushedAt: str(snapshot, ["pushedAt", "pushed_at", "updatedAt", "updated_at"]),
    archived: snapshot.archived === true,
    score: num(snapshot, ["score", "reliabilityScore", "trendingScore"]),
    savedFrom,
    blurb: blurbOf(snapshot),
  }
}

export function savedFromOf(snapshot: Record<string, unknown>): SavedFrom | null {
  const value = str(snapshot, ["savedFrom", "saved_from"])
  return value === "discovery" || value === "trending" ? value : null
}

export function noteOf(snapshot: Record<string, unknown>): string {
  return str(snapshot, ["note", "savedFor", "saved_for"])?.slice(0, NOTE_MAX) ?? ""
}

export function detailsHref(fullName: string): string | null {
  if (!/^[-._a-zA-Z0-9]+\/[-._a-zA-Z0-9]+$/.test(fullName)) return null
  return `/gitlense?repo=${encodeURIComponent(`https://github.com/${fullName}`)}`
}

export function gitlenseHref(url: string): string {
  return `/gitlense?repo=${encodeURIComponent(url)}`
}

export function issueBodyOf(snapshot: Record<string, unknown>): string {
  const body = str(snapshot, ["body", "bodyText", "description"])
  if (!body) return ""
  return body.replace(/\s+/g, " ").trim().slice(0, 400)
}

export function markdownList(records: readonly BookmarkRecord[]): string {
  return records.map((record) => {
    if (record.kind === "repo") {
      const facts = describeRepo(record)
      return `- [${facts.fullName}](${record.url})${facts.description ? ` — ${facts.description}` : ""}`
    }
    return `- [${record.title}](${record.url})`
  }).join("\n")
}
