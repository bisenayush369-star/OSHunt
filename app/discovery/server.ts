// Shared by the Discovery API routes (server only): read GitHub's JSON without trusting it, map it to the shapes the
// page uses, and turn an error into an answer the visitor can read.
//
// Everything that comes back from GitHub is checked before it goes to the browser, so a surprise in GitHub's
// response (a wrong type, a missing field, a `javascript:` link in a homepage field) never reaches the page.
//
// Suggested location: components/lib/discovery/server.ts

import { NextResponse } from "next/server"
import { GithubApiError, NeedsGithubConnectError } from "@/components/lib/github"
import { clientIp } from "@/components/lib/ratelimit"
import { computeReliabilityScore, computeTrendingScore, detectFrameworks } from "@/components/lib/discovery/ranking"
import type { Repo } from "@/components/types/discovery"

// The visitor's address for rate limits. One implementation, shared with the middleware and the other routes.
export { clientIp }

type Obj = Record<string, unknown>

export const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {})
export const str = (v: unknown, max = 400) => (typeof v === "string" ? v.slice(0, max) : "")
export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0)
export const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : "")
export const avatar = (v: unknown) => (typeof v === "string" && v.startsWith("https://avatars.githubusercontent.com/") ? v.slice(0, 300) : "")
export const login = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9-]{1,39}$/.test(v) ? v : "")

// A homepage is free text that the repository owner typed. Only a real http(s) address is passed on.
function web(v: unknown) {
  if (typeof v !== "string" || !v || v.length > 200) return null
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null
  } catch {
    return null
  }
}

/**
 * One GitHub repository object, as the page's `Repo`. Returns null when the object is not a repository at all.
 * The scores are the same quick estimates the grid uses (see ranking.ts), so a card and its panel agree.
 */
export function mapRepo(raw: unknown): Repo | null {
  const r = obj(raw)
  const fullName = str(r.full_name, 201)
  const htmlUrl = str(r.html_url, 300)
  if (!/^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/.test(fullName) || !htmlUrl.startsWith("https://github.com/")) return null

  const [ownerFromName, nameFromName] = fullName.split("/")
  const owner = obj(r.owner)
  const license = obj(r.license)
  const spdx = str(license.spdx_id, 40)
  const topics = (Array.isArray(r.topics) ? r.topics : [])
    .filter((t): t is string => typeof t === "string" && /^[a-z0-9][a-z0-9-]{0,49}$/.test(t))
    .slice(0, 20)

  const draft: Repo = {
    id: num(r.id),
    name: str(r.name, 100) || nameFromName,
    fullName,
    owner: login(owner.login) || ownerFromName,
    ownerAvatar: avatar(owner.avatar_url) || null,
    description: str(r.description, 400) || null,
    homepage: web(r.homepage),
    language: str(r.language, 40) || null,
    topics,
    stars: num(r.stargazers_count),
    forks: num(r.forks_count),
    openIssues: num(r.open_issues_count),
    watchers: num(r.watchers_count),
    license: spdx && spdx !== "NOASSERTION" ? spdx : str(license.name, 80) || null,
    updatedAt: iso(r.pushed_at) || iso(r.updated_at) || null,
    createdAt: iso(r.created_at) || null,
    htmlUrl,
    archived: r.archived === true,
    frameworks: detectFrameworks(topics),
    reliabilityScore: 0,
    trendingScore: 0,
  }
  return { ...draft, reliabilityScore: computeReliabilityScore(draft), trendingScore: computeTrendingScore(draft) }
}

/**
 * The answer for a failed call. GitHub's own error text can carry account details, so the page only gets the
 * readable message the shared GitHub helper already wrote. `route` names the route in the server log.
 */
export function failure(err: unknown, route: string) {
  if (err instanceof NeedsGithubConnectError) {
    return NextResponse.json({ error: "Connect your GitHub account to load repositories.", code: "needs_github_connect" }, { status: 403 })
  }
  if (err instanceof GithubApiError) {
    if (err.status === 404) return NextResponse.json({ error: "That repository was not found, or it is private.", code: "not_found" }, { status: 404 })
    const status = err.rateLimited ? 429 : err.status === 401 ? 401 : err.status === 504 ? 504 : 502
    const headers: Record<string, string> = {}
    if (err.rateLimited) {
      const wait = err.retryAfterSeconds ?? (err.resetAt ? Math.max(1, Math.ceil((err.resetAt - Date.now()) / 1000)) : null)
      if (wait) headers["Retry-After"] = String(wait)
    }
    return NextResponse.json({ error: err.message, ...(err.rateLimited ? { code: "rate_limited" } : {}) }, { status, headers })
  }
  console.error(`[${route}]`, err)
  return NextResponse.json({ error: "Failed to load this repository." }, { status: 500 })
}
