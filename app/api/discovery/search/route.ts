// GET /api/discovery/search: one page of GitHub repositories for the Discovery page.
//
// The page sends its plan as plain parameters (kw, language, license, org, minStars, ..., page, level). This route reads them with the
// same checks the page uses and builds GitHub's search string from the plan with the same function the page shows its chips from, so
// the two cannot disagree. Nothing a visitor typed is pasted into GitHub's address: the search string is made only from words and
// numbers that passed the checks in prompt.ts, and it is URL-encoded as a single value.

import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { GithubApiError, NeedsGithubConnectError, createGithubClient } from "@/components/lib/github"
import { checkRateLimit } from "@/components/lib/ratelimit"
import { canAffordUsage, consumeQuota } from "@/components/lib/quota"
import { buildGithubSearch, isSearchable, planFromParams } from "@/components/lib/discovery/prompt"
import { clientIp, failure, mapRepo, num, obj } from "@/app/discovery/server"
import type { Repo } from "@/components/types/discovery"

export const maxDuration = 30

const PAGE_SIZE = 12
// GitHub serves only the first 1,000 results of a search, so the last page that can exist is floor(1000 / 12). The page uses the same number.
const MAX_RESULTS = 1000
const MAX_PAGE = Math.floor(MAX_RESULTS / PAGE_SIZE)
// One search costs one unit of a signed-in user's GitHub allowance, even when a second, wider try was needed to find anything.
const SEARCH_COST = 1

const querySchema = z.object({
  page: z.string().regex(/^[1-9]\d{0,2}$/),
  level: z.enum(["0", "1"]).optional(),
})

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const query = querySchema.safeParse({ page: params.get("page") ?? "1", level: params.get("level") ?? undefined })
  if (!query.success || Number(query.data.page) > MAX_PAGE) return NextResponse.json({ error: "Invalid search.", code: "bad_search" }, { status: 400 })
  const page = Number(query.data.page)
  // The first page is sent without a level, and the server chooses. Later pages repeat the level the first page used.
  const asked: 0 | 1 | null = query.data.level === undefined ? null : query.data.level === "1" ? 1 : 0

  // Anything in the parameters that does not pass the page's own checks is dropped here, never passed on.
  const plan = planFromParams(params)
  if (!isSearchable(plan)) return NextResponse.json({ error: "There is nothing to search for yet.", code: "empty_search" }, { status: 400 })

  const rateLimitResult = await checkRateLimit(`discovery-search:${clientIp(req)}`, { limit: 10, windowMs: 10_000 })
  if (!rateLimitResult.success) {
    return NextResponse.json({ error: "Too many requests. Please try again shortly." }, { status: 429, headers: { "Retry-After": String(rateLimitResult.retryAfter || 10) } })
  }

  try {
    const gh = await createGithubClient()

    // Check first, spend after it worked, so an over-limit user never triggers a GitHub call.
    let chargeUser = gh.userId
    if (chargeUser) {
      try {
        const allowance = await canAffordUsage(chargeUser, { github: SEARCH_COST })
        if (!allowance.allowed) {
          // `reason` is a short code ("github_quota_exhausted"); a visitor is shown a sentence.
          const used = allowance.reason === "github_quota_exhausted"
          return NextResponse.json(
            { error: used ? "You have used your GitHub allowance for now. It renews every 24 hours." : "Your account could not be checked. Please sign in again.", code: used ? "quota_exhausted" : "account_not_found" },
            { status: 403 },
          )
        }
      } catch (err) {
        // If the quota check fails for unexpected reasons, log and still answer (without charging).
        console.error("[/api/discovery/search] quota check failed:", err)
        chargeUser = null
      }
    }

    const now = Date.now()
    const ask = async (level: 0 | 1) => {
      const search = buildGithubSearch(plan, level, now)
      const apiPath = `/search/repositories?q=${encodeURIComponent(search.q)}${search.sort ? `&sort=${search.sort}&order=desc` : ""}&per_page=${PAGE_SIZE}&page=${page}`
      const res = await gh.get(apiPath, { label: "/search/repositories", revalidate: 300 })
      // 422 is GitHub saying it cannot read the search string (too many operators, for one): the search is the problem, not GitHub.
      if (res.status === 422) return null
      if (!res.ok) throw await gh.fail(res, "/search/repositories")
      const data = obj(await res.json().catch(() => null))
      const items = (Array.isArray(data.items) ? data.items : []).map(mapRepo).filter((repo): repo is Repo => repo !== null)
      return { search, level, items, total: Math.max(0, Math.floor(num(data.total_count))) }
    }

    let found = await ask(asked ?? 0)
    // First page, no level given: when nothing matched every word, try once more with fewer words and README files included.
    if (found && asked === null && page === 1 && found.total === 0 && plan.keywords.length > 0) {
      const wider = buildGithubSearch(plan, 1, now)
      if (wider.q !== found.search.q) found = (await ask(1)) ?? found
    }
    if (!found) return NextResponse.json({ error: "GitHub could not read this search. Try fewer words or fewer filters.", code: "bad_search" }, { status: 400 })

    if (chargeUser) {
      try {
        await consumeQuota(chargeUser, { github: SEARCH_COST })
      } catch (err) {
        console.error("[/api/discovery/search] quota update failed:", err)
      }
    }

    return NextResponse.json({
      items: found.items,
      total: found.total,
      hasMore: page < MAX_PAGE && page * PAGE_SIZE < Math.min(found.total, MAX_RESULTS),
      page,
      level: found.level,
      words: found.search.words,
      q: found.search.q,
    })
  } catch (err) {
    if (err instanceof NeedsGithubConnectError || err instanceof GithubApiError) return failure(err, "/api/discovery/search")
    // `failure` words an unknown error for a single repository, which is wrong here.
    console.error("[/api/discovery/search]", err)
    return NextResponse.json({ error: "Failed to load repositories." }, { status: 500 })
  }
}
