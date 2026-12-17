import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { GithubApiError, NeedsGithubConnectError, createGithubClient, type GithubClient } from "@/components/lib/github"
import { checkRateLimit } from "@/components/lib/ratelimit"
import { canAffordUsage, consumeQuota } from "@/components/lib/quota"
import { readReadme } from "@/components/lib/readme-insight"
import type { ReadmeInsight } from "@/components/lib/readme-insight"
import { computeRepoFacts, indexTree, type TreeEntry } from "@/components/lib/repoFacts"
import { buildGuide, parseCompose, parseEnvNames, parseGoMod, parsePackageJson, parsePyproject, type Guide, type Published } from "@/app/discovery/guide"
import { detectFrameworksFromPackageJson } from "@/components/lib/discovery/ranking"
import { markdownExcerpt } from "@/components/lib/discovery/utils"
import { avatar, clientIp, failure, iso, login, mapRepo, num, obj, str } from "@/app/discovery/server"
import type { CommitInfo, Contributor, LanguageBreakdown, ReleaseInfo, Repo, RepoDetail } from "@/components/types/discovery"

export const maxDuration = 30

// What one call costs against a signed-in user's GitHub allowance. A call makes up to a dozen GitHub requests, all for one
// repository (seven for the panel, a few more to write the "Start" steps); raise this if the allowance should reflect that more closely.
const DETAILS_COST = 1

const querySchema = z.object({ repo: z.string().regex(/^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/) })

async function read(gh: GithubClient, apiPath: string, label: string, options: { accept?: string; emptyOn?: number[] } = {}) {
  const res = await gh.get(apiPath, { label, accept: options.accept, revalidate: 600 })
  if (options.emptyOn?.includes(res.status)) return null
  if (!res.ok) throw await gh.fail(res, label)
  return res
}

const json = async (res: Response | null) => (res ? ((await res.json().catch(() => null)) as unknown) : null)

function languagesOf(raw: unknown): LanguageBreakdown[] {
  const bytes = Object.entries(obj(raw)).map(([language, n]) => ({ language: language.slice(0, 40), bytes: num(n) })).filter(l => l.bytes > 0)
  const total = bytes.reduce((sum, l) => sum + l.bytes, 0)
  if (!total) return []
  return bytes
    .map(l => ({ language: l.language, percent: Math.round((l.bytes / total) * 1000) / 10 }))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 6)
}

type Soft = <T>(label: string, run: () => Promise<T>, fallback: T) => Promise<T>

const RAW = "application/vnd.github.raw+json"
// Where the package registries are asked whether a name is published. Override for a mirror; the default is the public one.
const NPM_URL = (process.env.NPM_REGISTRY_URL || "https://registry.npmjs.org").replace(/\/+$/, "")
const PYPI_URL = (process.env.PYPI_URL || "https://pypi.org").replace(/\/+$/, "")

function frameworksOf(text: string | null): RepoDetail["packageJsonFrameworks"] {
  if (!text) return null
  try {
    const pkg: unknown = JSON.parse(text)
    return typeof pkg === "object" && pkg !== null ? detectFrameworksFromPackageJson(pkg as Parameters<typeof detectFrameworksFromPackageJson>[0]) : null
  } catch {
    return null // a package.json that is not valid JSON is "could not tell", not an error
  }
}

// Is this name published? null when the registry could not be asked, so the guide says so instead of guessing.
async function registryAnswer(url: string, versionOf: (body: Obj) => string): Promise<Published> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: "application/json" }, next: { revalidate: 3600 } })
    if (res.status === 404) return { found: false }
    if (!res.ok) return null
    const version = versionOf(obj(await res.json().catch(() => null)))
    return /^[0-9A-Za-z.+-]{1,60}$/.test(version) ? { found: true, version } : null
  } catch {
    return null
  }
}
type Obj = Record<string, unknown>

// The steps for the Start section, read from the repository's top-level files. Every read here is optional: whatever
// GitHub does not give is left out of the steps and listed in `partial`, and the guide never throws.
async function guideOf(gh: GithubClient, path: string, repo: Repo, entries: TreeEntry[] | null, manifestText: string | null, start: ReadmeInsight["start"] | null, soft: Soft): Promise<Guide | null> {
  if (!entries) return null
  const names = entries.map(e => e.path)
  const byLower = new Map(names.map(n => [n.toLowerCase(), n]))
  const facts = computeRepoFacts(indexTree(entries))
  const text = (name: string) =>
    soft(
      "setup files",
      async () => {
        const res = await read(gh, `/repos/${path}/contents/${encodeURIComponent(name)}`, "/repos/{repo}/contents/{file}", { accept: RAW, emptyOn: [404] })
        return res ? (await res.text()).slice(0, 60_000) : null
      },
      null as string | null
    )
  const composeName = ["docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"].map(n => byLower.get(n)).find(Boolean) ?? null
  const goName = byLower.get("go.mod") ?? null
  const pyName = byLower.get("pyproject.toml") ?? null
  const needsCmd = !!goName && !byLower.has("main.go") && byLower.has("cmd")
  const [envText, composeText, goText, pyText, cmdDirs] = await Promise.all([
    facts.envExample ? text(facts.envExample) : null,
    composeName ? text(composeName) : null,
    goName ? text(goName) : null,
    pyName ? text(pyName) : null,
    needsCmd
      ? soft(
          "setup files",
          async () => {
            const rows = await json(await read(gh, `/repos/${path}/contents/cmd`, "/repos/{repo}/contents/cmd", { emptyOn: [404] }))
            return (Array.isArray(rows) ? rows : []).filter(r => obj(r).type === "dir").map(r => str(obj(r).name, 60)).filter(Boolean).slice(0, 6)
          },
          [] as string[]
        )
      : ([] as string[]),
  ])
  const pkg = manifestText ? parsePackageJson(manifestText) : null
  const py = pyText ? parsePyproject(pyText) : null
  const [npm, pypi] = await Promise.all([
    pkg?.name && !pkg.private && (pkg.library || pkg.bins.length) ? registryAnswer(`${NPM_URL}/${pkg.name.replace("/", "%2F")}/latest`, b => str(b.version, 60)) : null,
    py?.name ? registryAnswer(`${PYPI_URL}/pypi/${encodeURIComponent(py.name)}/json`, b => str(obj(b.info).version, 60)) : null,
  ])
  try {
    return buildGuide({
      fullName: repo.fullName,
      language: repo.language,
      files: names,
      facts,
      pkg,
      env: facts.envExample ? { file: facts.envExample, names: envText ? parseEnvNames(envText) : [] } : null,
      compose: composeName ? { file: composeName, ...(composeText ? parseCompose(composeText) : { ports: [], services: [] }) } : null,
      goMod: goText ? parseGoMod(goText) : null,
      py,
      cmdDirs,
      published: { npm, pypi },
      readmeStart: start,
    })
  } catch (err) {
    console.error("[/api/discovery/detail] guide failed:", err)
    return null
  }
}

export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse({ repo: req.nextUrl.searchParams.get("repo") ?? "" })
  if (!parsed.success) return NextResponse.json({ error: "Invalid repository.", code: "bad_repo" }, { status: 400 })
  const [owner, name] = parsed.data.repo.split("/")

  const rateLimitResult = await checkRateLimit(`discovery-detail:${clientIp(req)}`, { limit: 12, windowMs: 10_000 })
  if (!rateLimitResult.success) {
    return NextResponse.json({ error: "Too many requests. Please try again shortly." }, { status: 429, headers: { "Retry-After": String(rateLimitResult.retryAfter || 10) } })
  }

  try {
    const gh = await createGithubClient()
    const path = gh.path(owner, name)
    if (!path) return NextResponse.json({ error: "Invalid repository.", code: "bad_repo" }, { status: 400 })

    // Check first, spend after it worked, so an over-limit user never triggers a GitHub call.
    let chargeUser = gh.userId
    if (chargeUser) {
      try {
        const allowance = await canAffordUsage(chargeUser, { github: DETAILS_COST })
        if (!allowance.allowed) return NextResponse.json({ error: allowance.reason }, { status: 403 })
      } catch (err) {
        // If the quota check fails for unexpected reasons, log and still answer (without charging).
        console.error("[/api/discovery/detail] quota check failed:", err)
        chargeUser = null
      }
    }

    const partial: string[] = []
    const soft: Soft = async (label, run, fallback) => {
      try {
        return await run()
      } catch (err) {
        // A rate limit would fail every call that follows, so it is reported as one clear error, not as several gaps.
        if (err instanceof NeedsGithubConnectError || (err instanceof GithubApiError && err.rateLimited)) throw err
        partial.push(label)
        return fallback
      }
    }

    const [repoRes, languages, contributors, readmeText, release, commits, manifestText, entries] = await Promise.all([
      read(gh, `/repos/${path}`, "/repos/{repo}", { emptyOn: [404] }),
      soft("languages", async () => languagesOf(await json(await read(gh, `/repos/${path}/languages`, "/repos/{repo}/languages"))), [] as LanguageBreakdown[]),
      soft(
        "contributors",
        async () => {
          const rows = await json(await read(gh, `/repos/${path}/contributors?per_page=6`, "/repos/{repo}/contributors", { emptyOn: [204] }))
          return (Array.isArray(rows) ? rows : [])
            .map((row): Contributor => ({ login: login(obj(row).login), avatarUrl: avatar(obj(row).avatar_url) || null, htmlUrl: `https://github.com/${login(obj(row).login)}`, contributions: num(obj(row).contributions) }))
            .filter(c => c.login)
            .slice(0, 6)
        },
        [] as Contributor[]
      ),
      soft(
        "readme",
        async () => {
          const res = await read(gh, `/repos/${path}/readme`, "/repos/{repo}/readme", { accept: "application/vnd.github.raw+json", emptyOn: [404] })
          return res ? await res.text() : null
        },
        null as string | null
      ),
      soft(
        "release",
        async () => {
          const r = obj(await json(await read(gh, `/repos/${path}/releases/latest`, "/repos/{repo}/releases/latest", { emptyOn: [404] })))
          const url = str(r.html_url, 300)
          return r.tag_name && url.startsWith("https://github.com/")
            ? ({ tagName: str(r.tag_name, 80), name: str(r.name, 120) || null, publishedAt: iso(r.published_at) || null, htmlUrl: url } satisfies ReleaseInfo)
            : null
        },
        null as ReleaseInfo | null
      ),
      soft(
        "commits",
        async () => {
          // 409 is what GitHub answers for a repository with no commits yet.
          const rows = await json(await read(gh, `/repos/${path}/commits?per_page=5`, "/repos/{repo}/commits", { emptyOn: [409] }))
          return (Array.isArray(rows) ? rows : [])
            .map((row): CommitInfo => {
              const commit = obj(obj(row).commit)
              return {
                sha: str(obj(row).sha, 40).slice(0, 7),
                message: str(commit.message, 400).split("\n")[0].slice(0, 160),
                authorLogin: login(obj(obj(row).author).login) || null,
                date: iso(obj(commit.author).date) || null,
              }
            })
            .filter(c => c.sha)
            .slice(0, 5)
        },
        [] as CommitInfo[]
      ),
      soft(
        "package.json",
        async () => {
          const res = await read(gh, `/repos/${path}/contents/package.json`, "/repos/{repo}/contents/package.json", { accept: RAW, emptyOn: [404] })
          return res ? (await res.text()).slice(0, 200_000) : null
        },
        null as string | null
      ),
      soft(
        "files",
        async () => {
          const rows = await json(await read(gh, `/repos/${path}/contents`, "/repos/{repo}/contents", { emptyOn: [404] }))
          if (!Array.isArray(rows)) return null
          return rows
            .map((row): TreeEntry => ({ path: str(obj(row).name, 200), type: str(obj(row).type, 20) }))
            .filter(e => e.path)
            .slice(0, 600)
        },
        null as TreeEntry[] | null
      ),
    ])

    if (!repoRes) return NextResponse.json({ error: "This repository was not found.", code: "not_found" }, { status: 404 })
    const repo = mapRepo(await json(repoRes))
    if (!repo) throw new GithubApiError("GitHub sent a response we couldn't read. Please try again.", { status: 502 })

    const insight = readmeText ? readReadme(readmeText, repo.topics, repo.description ?? "") : null
    const guide = await guideOf(gh, path, repo, entries, manifestText, insight?.start ?? null, soft)

    if (chargeUser) {
      try {
        await consumeQuota(chargeUser, { github: DETAILS_COST })
      } catch (err) {
        console.error("[/api/discovery/detail] quota update failed:", err)
      }
    }

    const detail: RepoDetail = {
      languages,
      contributors,
      readmeExcerpt: readmeText ? markdownExcerpt(readmeText) || null : null,
      latestRelease: release,
      recentCommits: commits,
      packageJsonFrameworks: frameworksOf(manifestText),
    }
    return NextResponse.json({ repo, detail, readme: insight, guide, partial: [...new Set(partial)] })
  } catch (err) {
    return failure(err, "/api/discovery/detail")
  }
}