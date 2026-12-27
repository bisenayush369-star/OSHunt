# OSHunt: architecture

## Stack

| Area | Used |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| Interface | Tailwind CSS v4, shadcn/ui, lucide-react, Framer Motion, SWR |
| Auth | Auth.js v5 (`next-auth`), JWT sessions |
| Data | PostgreSQL through Prisma |
| Rate limits | Upstash Redis, in-memory fallback |
| Code parsing | tree-sitter (WASM grammars) |
| AI | One router over several providers, used when their key is set |
| Hosting | Netlify |

## Folders

```text
app/
  api/            route handlers
  discovery/      Discovery page, server search and guide logic
  trending/       Trending page
  hunt/           Hunt page
  gitlense/       GitLense page
  bookmarks/      saved items
components/
  lib/            GitHub client, AI router, auth, quotas, rate limits
    repoIntelligence/   GitLense engine
    bookmarks/          bookmark rules and server helpers
    discovery/          prompt reading, ranking, colours, cache
  site/           navbar and footer config, shared styles
  ui/             shadcn/ui parts, navbar, footer
middleware.ts     same-origin check, rate limits, security headers
auth.ts           Auth.js exports
prisma/           database schema
```

## Request flow

```mermaid
flowchart TB
  B["Browser"] --> M["middleware.ts<br/>same-origin check, rate limits, headers"]
  M --> R["app/api route<br/>session check, quota check"]
  R --> G["GitHub REST API"]
  R --> L["AI router"]
  R --> P[("PostgreSQL")]
  M --> U[("Upstash Redis")]
```

A limit is checked before the work and charged only after it succeeds.

## API routes

| Area | Routes under `/api` | Sign-in | Limits |
| --- | --- | --- | --- |
| Accounts | `register`, `auth/*`, `onboarding` | As needed | 10 per minute on sign-up, sign-in and password reset |
| Discovery | `discovery/search`, `discovery/detail` | Not required | Per network; daily quota when signed in |
| Trending | `trending`, `trending/repo` | List: yes | Daily quota |
| Hunt | `issues`, `proposal` | Yes | Daily quota |
| GitLense | `gitlense`, `gitlense/dive`, `gitlense/issue`, `chat`, `repo-insight`, `repo-qna` | Yes | Daily quota |
| Bookmarks | `bookmarks`, `bookmarks/[kind]/[key]` | Yes | Own per-user limits |
| GitHub link | `github/status`, `github/disconnect` | Yes | |
| Profile | `profile-checkup`, `diagnostic` | Yes | Daily quota |
| Profile data | `profile-overview`, `explain`, `search` | Not required | Per network |
| Other | `contact`, `usage`, `health` | `usage`: yes | Contact: 5 per minute |

## GitHub access

For each request the server picks, in this order:

1. The signed-in user's connected GitHub token (stored encrypted).
2. The token from GitHub sign-in.
3. The server's `GITHUB_TOKEN`, also used for visitors.

Keep `GITHUB_TOKEN` limited to public repositories: visitors' requests run with it.

## AI router

`components/lib/llmRouter.ts`. Uses every provider that has a key set, tries the fastest first (or the order in `LLM_PROVIDER_ORDER`), shares one call between identical prompts that run together, and can cache answers. Each call is logged with provider, model, time and success.

## GitLense engine

`components/lib/repoIntelligence/`. Parses source with tree-sitter, builds a symbol index and import graph, ranks the files that matter for the question and reads them within a size budget. Cached per commit: an unchanged repository costs one check, a small change re-reads only changed files.

## Data

| Model | Holds |
| --- | --- |
| `User`, `Account`, `VerificationToken` | Accounts, linked sign-ins, hashed reset codes |
| `GitHubConnection` | Encrypted GitHub token, revoke time |
| `Bookmark` | Saved repositories and issues |
| `UserQuota` | GitHub reads and AI answers used, and when they reset |
| `RepoHealthCache` | Hunt's per-repository signals |
| `ApiProvider` | Provider settings the AI router reads |
| `ApiUsage` | Request log. Optional: writes are skipped if the table is missing |

`UserQuota` must exist in the schema. Without it, limits are counted in one server's memory only, so they are not shared and reset on every restart.

## Security

- Passwords: PBKDF2-SHA512, 120,000 rounds, constant-time compare.
- Reset codes: six digits, stored as a hash, attempts limited.
- Sessions: JWT, 14 days, `httpOnly`, `sameSite=lax`, `Secure` in production.
- Writes from another origin are refused. Sign-in redirects stay on this site.
- GitHub tokens at rest: AES-256-GCM.
- Enforced headers include HSTS and framing protection. The full Content-Security-Policy is report-only.
- Secrets live in environment variables. Nothing secret is prefixed `NEXT_PUBLIC_`.

## Deploy

Netlify builds the app. Environment variable names are listed in `README.md`; values are set in the host's settings and never committed.
