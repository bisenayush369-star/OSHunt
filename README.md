<div align="center">

<h1><img src="docs/oshunt-banner.svg" alt="OSHunt" width="100%"></h1>

**Find an open source issue you can finish.**<br>
Pick a project, check the issue before you claim it, read the repo, then open the pull request yourself on GitHub.

<img src="docs/oshunt-flow.svg" alt="Four steps: find a project with Discovery or Trending, pick an issue in Hunt, read the repo first in GitLense, then open the pull request on GitHub." width="100%">

[![Live](https://img.shields.io/badge/live-oshunt.in-a8ff3e?style=flat-square&labelColor=0a0a0a)](https://oshunt.in)
![Next.js](https://img.shields.io/badge/Next.js-16-262626?style=flat-square&labelColor=0a0a0a&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-262626?style=flat-square&labelColor=0a0a0a&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-262626?style=flat-square&labelColor=0a0a0a&logo=typescript&logoColor=3178C6)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-262626?style=flat-square&labelColor=0a0a0a&logo=tailwindcss&logoColor=06B6D4)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma-262626?style=flat-square&labelColor=0a0a0a&logo=prisma&logoColor=white)

[Live site](https://oshunt.in) · [What it does](#what-it-does) · [Under the hood](#under-the-hood) · [Security](#security) · [Run it locally](#run-it-locally) · [Contact](#contact)

</div>

> [!NOTE]
> **In short.** OSHunt is a live, full-stack web app that takes a developer from "I want to contribute to open source" to an open pull request. It finds projects and issues, rates how likely a fix is to be merged from the repo's own history, and briefs you on the code before you start. Built with Next.js 16, React 19, TypeScript and PostgreSQL. Free to use at [oshunt.in](https://oshunt.in).

## Why it exists

Contributing to open source starts with three questions: which projects are alive, which issues are still free, and where in the code to begin. Answering them by hand takes a lot of tabs and some guesswork. OSHunt answers them from GitHub's own data, in one place, and then steps aside. You open the pull request yourself.

## What it does

| Tool | Open it when | What you get |
| --- | --- | --- |
| **Discovery** | You want a project but do not know where to look | Describe it in plain words and get matching repos. Each result says how it matched, how dependable it looks and how to start it. Your sentence is read by plain rules, with no AI model. |
| **Trending** | You want to see what is popular or new | The most starred repos of all time, or the best new ones from the last 7, 30 or 90 days. Search any repo, filter and sort (including by stars per day), and open a details panel with its stars over time, activity and tech stack. |
| **Hunt** | You know your stack and want an issue you can fix | Open issues by language, difficulty, repo activity and bounty. Merge odds come from the repo's recent pull requests. Draft proposal writes a short comment you edit and post yourself. |
| **GitLense** | You found a repo or an issue and want to understand it first | A plain-English overview, a nine-step roadmap from fork to merged pull request written for your level, and a chat that already knows the repo. |

Bookmarks keeps the repos and issues you saved. The dashboard shows what you have used today and what is left.

## Your first pull request

1. **Create a free account.** All four tools need one. Sign in with GitHub, Google or an email address.
2. **Find a project.** Describe what you want in Discovery, or open Trending to see what is popular or new.
3. **Pick an issue.** In Hunt, add your language or framework and choose a difficulty. Sort by merge odds, merge speed, unassigned first or biggest bounty.
4. **Check before you claim.** Open an issue to see who is on it. Draft proposal writes a short comment that you edit and post yourself.
5. **Read the repo first.** Open in GitLense gives you an overview, a roadmap and a chat that knows the code.
6. **Make the change on GitHub.** Fork, change, open the pull request. OSHunt never does this part for you.

Short on time? Create an account, open Hunt, sort by best merge odds, and press **Open in GitLense** on any issue.

### What it will not do

- **It never changes GitHub.** OSHunt cannot open an issue, post a comment or send a pull request for you.
- **Bounties are read, not checked.** The amount comes from the issue text. OSHunt cannot see whether a bounty is still open.
- **Merge odds are a guide.** They come from how a repo handled its recent pull requests from outside contributors. A repo with too little history gets no rating.
- **AI can be wrong.** Hunt's draft comments and everything GitLense writes come from a language model. Read them against the issue and the code.

## Under the hood

The parts worth reading code for. Each row links to the file.

| Area | What it does | Code |
| --- | --- | --- |
| **Merge odds and bounties** (Hunt) | Rates a repo by how its recent pull requests from outside contributors ended, and reads a bounty from the issue text. Neither number is made up for the page, and a repo with too little history gets no rating. One pure module serves the API route and the browser. | [`hunt-signals.ts`](components/lib/hunt-signals.ts) |
| **Repo briefing** (GitLense) | Parses source files with tree-sitter (TypeScript, JavaScript, Python, Go, Rust, Java, C#, C, C++, Ruby, PHP), builds a symbol index and an import graph, then ranks the files that matter for the question and reads them within a size budget. Cached per commit: an unchanged repo costs one SHA check, and a small change re-reads only the changed files. | [`repoIntelligence/`](components/lib/repoIntelligence) |
| **AI router** | One router over 15 supported providers, using the ones that have a key set. It remembers how fast each one answered and tries the fastest first, or follows an order you set. Identical prompts running at the same time share one call, and an opt-in cache can keep answers. | [`llmRouter.ts`](components/lib/llmRouter.ts) |
| **GitHub client** | Reads with the signed-in user's own GitHub access first and falls back to the server token, so one shared token does not carry every user. Every call has a 10 second timeout and one quick retry for transient errors. The API version is pinned, and errors are rewritten for end users with the time the rate limit resets. | [`github.ts`](components/lib/github.ts) |
| **Usage limits** | A daily allowance in two pools, GitHub reads and AI answers, plus a per-minute cap. Counted on the server. | [`quota.ts`](components/lib/quota.ts) |
| **Abuse protection** | Rate limits per route group, shared through Redis, with an in-memory fallback so an outage does not switch them off. Cross-site writes are refused. | [`ratelimit.ts`](components/lib/ratelimit.ts), [`middleware.ts`](middleware.ts) |
| **Accounts** | Email and password, GitHub and Google sign-in, JWT sessions, and password reset by an emailed six-digit code that is stored hashed. | [`auth.ts`](components/lib/auth.ts), [`app/api/auth`](app/api/auth) |
| **Discovery** | Turns a plain-language request into a GitHub search with rules, not a model, and shows every part it understood as a chip you can remove. | [`app/discovery`](app/discovery) |

### How it is put together

```mermaid
flowchart TB
    B["Browser<br/>Next.js pages"] --> M["Middleware<br/>same-origin check, rate limits, security headers"]
    M --> R["Route handlers<br/>app/api"]
    R --> G["GitHub API"]
    R --> L["LLM router<br/>any provider with a key"]
    R --> P[("PostgreSQL<br/>Prisma")]
    R --> U[("Upstash Redis<br/>rate limits")]
```

Which GitHub access a request uses:

```mermaid
flowchart LR
    A["A tool needs GitHub data"] --> B{"The user's own<br/>GitHub access?"}
    B -- "yes: connected account,<br/>then GitHub sign-in" --> U["Use it"]
    B -- no --> C{"Server GITHUB_TOKEN set?"}
    C -- yes --> S["Use the server token"]
    C -- no --> E["Ask the user to connect GitHub"]
```

### Stack

| Area | Used |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| Interface | Tailwind CSS v4, shadcn/ui, lucide-react, Framer Motion, SWR |
| Auth | Auth.js v5 (`next-auth`): email and password, GitHub and Google, JWT sessions |
| Data | PostgreSQL through Prisma |
| Rate limits | Upstash Redis, with an in-memory fallback |
| Code parsing | tree-sitter (WASM grammars) |
| AI | One router over 15 supported providers, used when their key is set: Gemini, Groq, OpenRouter, Z.AI, NVIDIA, Cohere, Anthropic, Meta, Cloudflare, Mistral, Aion Labs, DeepSeek, SiliconFlow, Hugging Face and GitHub Models |
| Hosting | Netlify |

### Project layout

```text
app/
  api/            route handlers: GitHub reads, AI calls, auth, bookmarks, usage
  discovery/      Discovery
  trending/       Trending
  hunt/           Hunt
  gitlense/       GitLense
components/
  lib/            GitHub client, LLM router, auth, quotas, rate limits
    repoIntelligence/   GitLense engine: parsing, symbol index, import graph, ranking, cache
  site/           navbar and footer config, shared styles
  ui/             shadcn/ui primitives and the navbar
middleware.ts     same-origin checks, rate limits, security headers
auth.ts           Auth.js exports
prisma/           database schema
```

## Security

- **Passwords** are salted and hashed with PBKDF2-SHA512 (120,000 rounds) and compared in constant time. Sign-up and reset enforce the same rules on the server that the form shows: 8 to 128 characters with upper and lower case, a number and a symbol.
- **Reset codes** are six digits and stored only as a hash. Guesses are limited per email and per network, and a successful reset ends every existing session on the account.
- **Sessions** are JWTs that last 14 days, in an `httpOnly`, `sameSite=lax` cookie that is `Secure` in production.
- **Cross-site requests** that change data are rejected in the middleware, and the redirect after sign-in only accepts paths on this site.
- **Rate limits** apply per route group: sign-in and sign-up, contact, AI calls and GitHub calls.
- **Headers** set in the middleware: Strict-Transport-Security, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy and a Content-Security-Policy that blocks framing, plugins and `<base>` hijacking.
- **GitHub tokens** that OSHunt stores are encrypted at rest with AES-256-GCM.
- **Read only.** Signing in with GitHub asks for your basic profile and email. OSHunt does not ask for private repositories and cannot change anything in your account.

Found a vulnerability? Email [hello.oshunt@gmail.com](mailto:hello.oshunt@gmail.com) instead of opening a public issue.

## Run it locally

You need Node.js 20.9 or newer and a PostgreSQL database.

```bash
git clone https://github.com/bisenayush369-star/OSHunt.git
cd OSHunt
npm install
```

Copy `.env.example` to `.env.local` and fill in the values (names are listed below). Then create the tables and start the dev server:

```bash
npx prisma db push --schema=prisma/backend/schema.prisma
npm run dev
```

Open `http://localhost:3000`.

<details>
<summary><strong>Environment variables</strong> (names only; keep the values in <code>.env.local</code> and out of git)</summary>

**Set these first**

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for Prisma |
| `AUTH_SECRET` | Signs session tokens. Create one with `npx auth secret` |
| `AUTH_URL` | Public address of the site, `http://localhost:3000` on your machine |
| `GITHUB_TOKEN` | A GitHub token the server uses for API reads. Without one, GitHub's anonymous limit applies and runs out quickly |

**AI features (GitLense and Hunt's Draft proposal)**

Set at least one provider key: `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `ZAI_API_KEY`, `NVIDIA_API_KEY`, `COHERE_API_KEY`, `ANTHROPIC_API_KEY`, `META_API_KEY`, `MISTRAL_API_KEY`, `CLOUDFLARE_API_KEY` (with `CLOUDFLARE_ACCOUNT_ID`) or `AIONLABS_API_KEY` (with `AIONLABS_BASE_URL`). Four more providers work the same way: `DEEPSEEK_API_KEY`, `SILICONFLOW_API_KEY`, `HUGGINGFACE_API_KEY` and `GITHUB_MODELS_KEY`.

`<PROVIDER>_MODEL` changes a provider's model. `LLM_PROVIDER_ORDER` fixes the order, for example `GEMINI,NVIDIA,COHERE`. Without it the router tries the fastest provider first.

**Optional**

| Variable | Purpose |
| --- | --- |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | Sign in with GitHub |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Sign in with Google |
| `GITHUB_CONNECT_CLIENT_ID`, `GITHUB_CONNECT_CLIENT_SECRET` | Let a signed-in user connect their GitHub account |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | Key for the stored GitHub tokens. Falls back to `AUTH_SECRET`, so use a separate value in production |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits shared by every server instance. Without them each instance counts on its own |
| `CLIENT_IP_HEADER` | The header your host uses to pass on the visitor's IP address |
| `ALERT_EMAIL_USER`, `ALERT_EMAIL_PASS` | A Gmail address and its app password, used to send password-reset codes |
| `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` | Deliver messages from the contact form |
| `NEXT_PUBLIC_BMC_URL` | Where the "Buy me a coffee" button points |

</details>

## Contributing

OSHunt exists to help people contribute to open source, so contributions are welcome. Fork the repo, create a branch, make your change and open a pull request that says what changed and why. For a larger change, open an issue first so the direction is clear. Two ground rules keep the code consistent: use the design tokens (`--os-*`) in `components/site/site.css` instead of new colours, and keep Prisma out of `middleware.ts`.

## Free to use

OSHunt is free. Each account gets a daily allowance of GitHub reads and AI answers, and the dashboard shows what is left. If it saves you time, you can [buy me a coffee](https://oshunt.in/coffee). It pays for the servers and the models.

## Contact

[hello.oshunt@gmail.com](mailto:hello.oshunt@gmail.com) · [@OSHunt_web on X](https://x.com/OSHunt_web) · [GitHub](https://github.com/bisenayush369-star)

Built by Ayush, a solo developer building in public. [@AyushdevX on X](https://x.com/AyushdevX) · [Portfolio](https://ayushdevx.netlify.app)

<div align="center">

If OSHunt is useful to you, a star on GitHub helps other developers find it.

Built with ♥ by Ayush for open source contributors.

</div>