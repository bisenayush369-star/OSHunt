# OSHunt admin rebuild: toolkit evaluation

Date: 2026-11-07. Method: read-only. **Nothing was installed, no code from any evaluated project was run, and no API key was created or used.**
Addendum, 2026-11-13: item 17 (heydamir/unslop) was added at your request and applied to the admin UI. The same rules held for it: read-only, nothing installed, none of its scripts run, no key.
Addendum, 2026-11-17: you asked for the earlier look back with unslop and shadcn/ui. Item 3 changed: the shadcn/ui source files (not its CLI or MCP) are now used, copied by hand into the admin; item 17's use was extended; items 4, 9 and 10 are unchanged and listed again in section 2 as things I did not do and am offering. Nothing was installed, none of any evaluated project's scripts was run, and no key was created or used.
Scope: the rebuilt owner-only admin (Next.js 16 App Router, React 19.2, TypeScript strict, Tailwind v4, the unified `radix-ui` package, Prisma 6 on Postgres/Neon, recharts 3, lucide-react v1).

## 0. How the facts were gathered, and what could not be verified

- **Repositories:** shallow, blob-less, no-checkout `git clone --depth 1` through the session's read-only git proxy, then `git show HEAD:<file>` for README, license, manifests and hook configs. Last-commit dates come from git itself.
- **unslop:** shallow clone (`--depth 1`) through the same read-only git proxy, checked out into a directory of its own (HEAD 97daa3eb, last commit 2026-11-09, both read from git), then read as text: `README.md`, `LICENSE`, `skills/unslop/SKILL.md`, `references/signs.md` and `references/tokens.md`. Its two scripts (`snapshot.mjs`, `story.mjs`) were not run. The other three reference files (`visuals.md`, `effects.md`, `refs.md`) cover generated images, image treatments and finished example screens; none of that was applied, because the admin has no hero image.
- **shadcn/ui source (2026-11-17):** a shallow clone of the shadcn-ui/ui GitHub repository through the same read-only git proxy, into a directory of its own. The `new-york-v4` component files were read with `git show HEAD:<path>` (HEAD dd41d19e, last commit 2026-11-11; the licence file says MIT). No script from that repository was run. The shadcn registry website was not reachable from the sandbox, so neither the CLI nor the registry's JSON was used. The 19 copies were produced from those files by four mechanical rules (`design.md` section 15).
- **npm packages:** `npm view <package>` (registry metadata only): version, license, last-modified date, `bin`, install scripts, dependency count. Queried: `@21st-dev/cli`, `@21st-dev/magic`, `@dietrichgebert/ponytail`, `impeccable`, `ui-ux-pro-max-cli`, `rea-agents`, `shadcn`, `@playwright/mcp`, `unlazy`. None of the nine declares a `preinstall`, `install` or `postinstall` script; that only means installing does not run code by itself, while running them with `npx` or enabling them as an agent plugin does.
- **Documentation pages:** WebFetch on the 21st.dev Magic repository, the shadcn MCP page and the Playwright MCP repository. WebFetch summarises pages with a small model, so wording from those three pages is a summary, not a quotation.
- **Not verified:** GitHub API-only data (stars, open issues, releases); whether any tool behaves as its README says at run time (nothing was executed); what 21st.dev's servers do with prompts; the repository `LeonxInx/unlazy` (see row 16).
- **Verdicts are my judgment for this task** (rebuilding one admin dashboard), not a rating of the projects.

## 1. Summary

Verdicts: **USED** = applied in this build, or part of how it was verified (sandbox only). **DEFER** = could help later, needs your approval to install. **SKIP** = not relevant to this task.

| # | Item | Type | Verdict | Why, in one line |
|---|---|---|---|---|
| 1 | 21st.dev CLI / Magic MCP | CLI + hosted MCP | SKIP | Needs a 21st.dev API key and sends prompts to their servers; generated components would fight `design.md`. |
| 2 | ponytail | Claude Code plugin (Node hooks) | SKIP | Hooks run on every turn and its goal (shortest code, no extra abstractions) pulls against a rebuild that needs a contract, tests and docs. |
| 3 | shadcn/ui: source files, MCP and CLI | Source files from GitHub; MCP + CLI | USED (source); MCP and CLI DEFER | The 19 admin components were copied by hand from the `new-york-v4` source (read-only, MIT) and scoped to the admin. The CLI and MCP write into the project and were not run; stock shadcn classes emit no CSS here until the `@theme` gap is fixed (section 3). |
| 4 | Figma MCP | Hosted MCP | DEFER | Its tools are listed in this session, but pushing the admin into Figma creates or changes a Figma file. That needs your approval and a file or permission from you. Not done; offered in section 2. |
| 5 | Playwright MCP | MCP server | DEFER | Playwright itself was used directly; the MCP adds an agent-facing layer you do not need yet. |
| 6 | Google Doc "WebDesign skills" | Link list | SKIP | Accessible; a title and four links, no instructions. |
| 7 | morluto/rea | MCP (reverse engineering) | SKIP | Analyses binaries and apps; unrelated to an admin dashboard. |
| 8 | Nutlope/hallmark | Design skill | SKIP | Builds themed landing pages from 50 themes; your admin already has its own identity. |
| 9 | pbakaus/impeccable | Design skill + CLI | DEFER | Best candidate for a second design check (`npx impeccable detect`), but running it downloads and executes package code. |
| 10 | nextlevelbuilder/ui-ux-pro-max-skill | Design skill + CLI | DEFER | The directives' design reference; not installed or run in this build (see section 3). |
| 11 | cathrynlavery/diagram-design | Skill (HTML + SVG diagrams) | SKIP | Nice for architecture diagrams; this build needs none. |
| 12 | blader/humanizer | Writing skill | SKIP | Rewrites prose; the admin has almost no marketing copy. |
| 13 | onyx-dot-app/onyx | Self-hosted app | SKIP | A knowledge-search platform (Docker); a different product category. |
| 14 | mvanhorn/last30days-skill | Research skill | SKIP | Searches Reddit, X and similar; no role in a UI build. |
| 15 | D4Vinci/Scrapling | Python library + MCP | SKIP | Web scraping; the admin scrapes nothing. |
| 16 | LeonxInx/unlazy | Unverified | SKIP | Could not be read (see below); the admin has no image galleries to lazy-load. |
| 17 | heydamir/unslop | Claude skill (UI audit) | USED | Its audit and craft rules were applied by hand to the admin UI, twice (`design.md` section 14 lists what held and every sign kept at your request); nothing installed, no script run. CC BY 4.0, credited. |
| - | Playwright (library), axe-core, node:test via tsx, PGlite | Test tooling | USED | Sandbox-only verification; none of it was added to your project. |

## 2. Recommended minimal toolkit

For this project, nothing new needs to be installed. The admin runs on what the project already has: `radix-ui`, `recharts`, `lucide-react`, `jose`, `zod`, `prisma`, `clsx`, `tailwind-merge`, `class-variance-authority`, and `tw-animate-css` (imported by your `app/globals.css`, used for the sheet and dialog animations).

Optional, each needing your approval first. **None of these was done**; I am offering them:

1. **Tests.** The tests I ran (39 `node:test` tests through `tsx`, a 20-step Playwright flow and an axe-core sweep) live in my sandbox, because they need stand-ins for Neon and e-mail. They are not in the zip. Adding them to your project means installing `tsx`, `playwright` and `axe-core`; say so and I will package them.
2. **A second design check.** `npx impeccable detect <dir or URL>` scans for common AI-design patterns. It is a read-only scan, but `npx` fetches and runs package code, so it counts as an installation.
3. **The shadcn CLI**, only for your own `components/ui` and only after the optional `@theme inline` fix in `docs/ADMIN_HANDOFF.md` is applied. The admin does not need it: its 19 shadcn components are copies in `components/admin/ui`, and the CLI should not be run into that folder.
4. **unslop in your own editor**, to audit future screens. Its README gives install steps for Claude Code, Codex and Google Antigravity (copy `skills/unslop` into the skills folder, then `/unslop` or `$unslop`). GitHub Copilot is not among them, so this doc does not assume Copilot can load the skill. Not done. `design.md` section 14 already carries the rules that apply to this admin, so Copilot can follow them without the skill.
5. **Pushing the admin into Figma** with the Figma tools connected to this session. It would create or change a Figma file, so I need your go-ahead and either a link to a Figma file or your permission to start a new one.
6. **ponytail** (a Claude Code plugin that runs hooks every turn), **the 21st.dev CLI** (it needs an API key that you create and keep in an environment variable; I will not create or use one) and **installing any MCP server** (shadcn, Playwright or another).
7. **Packaging the generator** that produced the 19 shadcn copies. It is a scratch script that applies the four rules in `design.md` section 15, and it is not in the zip.

## 3. Per-item notes

**1) 21st.dev CLI / Magic MCP.** `@21st-dev/cli` 1.18.0 (MIT, 2026-10-06) and `@21st-dev/magic` 0.2.3 (ISC, 2026-09-09, now a compatibility proxy for old configs). Purpose, per the npm descriptions: search, retrieve and install 21st.dev components from the terminal and configure the 21st MCP for your editor (`npx @21st-dev/cli@latest init --client claude`). It requires an API key from 21st.dev, passed as an `x-api-key` header or the `API_KEY_21ST` environment variable (older setups used `API_KEY`), and it forwards MCP messages to 21st.dev's servers; the page I read does not describe how that data is handled. Per the directives, no key was invented, requested or exposed. If you want it later: create the key yourself and keep it in an environment variable, never in a file that is committed.

**2) ponytail.** `DietrichGebert/ponytail` 5.3.3 (MIT, last commit 2026-10-29). Install: two separate prompts, `/plugin marketplace add DietrichGebert/ponytail` then `/plugin install ponytail@ponytail`. The Claude Code plugin registers `node` command hooks on `SessionStart`, `SubagentStart` and `UserPromptSubmit`. By default it also keeps a local record of each turn (cost, tokens, agent time, whether the tests pass) that feeds its "band" and "board" views, written as a per-project CSV under `~/.config/ponytail/band/`; an optional webhook is empty by default, and the README says everything stays on your machine by default. That is local code execution on every turn, which is a reason to review it before installing. Overlap: it pushes for the shortest solution and no unrequested abstractions, which is the opposite pressure from a rebuild that is meant to ship a shared contract, tests and a handoff document.

**3) shadcn MCP / CLI.** `shadcn` 4.23.0 (MIT, 2026-10-27, 32 runtime dependencies). `npx shadcn@latest mcp` lets an agent browse registries and install components; it writes into the project and needs no key for the default registry. **Finding that matters here:** your `app/globals.css` defines tokens only in `:root` and has no `@theme` block, so utilities such as `bg-primary`, `text-muted-foreground` and `border-border` generate no CSS in this project. Components pulled in by the shadcn CLI would render unstyled. The admin therefore owns its tokens (`app/admin/admin.css`, scoped to `.osa-root` and `body.osa-body`). **Update, 2026-11-17:** its shadcn components are now real shadcn/ui source: 19 files from the `new-york-v4` components at commit dd41d19e (MIT), copied by hand into `components/admin/ui` and changed only by four mechanical rules, so that they read those scoped tokens instead of theme utilities (`design.md` section 15). `components/admin/kit.tsx` wraps them. The CLI, the MCP and the registry website were not used. The optional site-wide `@theme` fix is described in `docs/ADMIN_HANDOFF.md`; it changes global CSS, so it needs your approval.

**4) Figma MCP.** The Figma tools are listed in this session; whether they are signed in was not checked. No Figma file or URL was provided for the admin, so none was called. This is unchanged on 2026-11-17: pushing the admin into Figma would create or change a file, so it waits for your approval (section 2, item 5).

**5) Playwright MCP.** `@playwright/mcp` 0.0.84 (Apache-2.0, 2026-11-03, 2 runtime dependencies); `claude mcp add playwright npx @playwright/mcp@latest`. It drives a browser through accessibility snapshots. Its own README states it is not a security boundary, lists `browser_run_code_unsafe` as equivalent to remote code execution, and allows all network origins by default. Playwright itself was used directly in the sandbox, which needs none of that.

**6) Google Doc "WebDesign skills".** `https://docs.google.com/document/d/1--1NiIw4dxEftYO6OUsBXDmkFo3q4FKqrMT5NnMeLq8/mobilebasic?pli=1` opened without a login. It contains a title and four links (threeui.com, tasteskill.dev, 21st.dev, gsap.com) and no instructions. Only 21st.dev is on your evaluation list; the other three were not evaluated.

**7) morluto/rea.** MIT, last commit 2026-11-07. `npx rea-agents setup` (a 49 MB npm package) registers an MCP server for reverse-engineering binaries, Electron and .NET apps and websites, and can optionally install Hopper. Unrelated to this task.

**8) Nutlope/hallmark.** MIT, last commit 2026-11-05, from Together AI. A design skill for Claude Code, Codex, Cursor and OpenCode with 50 themes for building pages. Its purpose is landing pages; it would replace the dark `#090909` + lime identity rather than extend it.

**9) pbakaus/impeccable.** Apache-2.0, `impeccable` 4.8.0 (2026-10-26), last commit 2026-11-06. `npx impeccable install` adds a hook that scans UI files an agent edits; `npx impeccable detect src/` and `npx impeccable detect <url>` scan a directory or a rendered page (the URL scan uses your installed Chrome or Edge). Its README describes 62 deterministic rules, no LLM and no API key. Useful as a second opinion on the finished admin. Not run here.

**10) nextlevelbuilder/ui-ux-pro-max-skill.** MIT, `ui-ux-pro-max-cli` 2.15.0 (2026-08-13), last commit 2026-11-05. A design-intelligence skill with a design-system generator; install via `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` + `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill`, or `npm install -g ui-ux-pro-max-cli` and `uipro init --ai claude`. The directives name it as the design reference. **It was not installed or run in this build.** The design follows the directives' own design rules and your saved design taste, and is written down in `design.md`. If you install it, ask it to review the admin against `design.md`.

**11) cathrynlavery/diagram-design.** MIT, last commit 2026-11-06. Draws diagrams as one HTML + SVG file; install `npx skills add cathrynlavery/diagram-design`. Its `PRIVACY.md` says it has no server, accounts, analytics or telemetry. Not needed here.

**12) blader/humanizer.** MIT, last commit 2026-10-28. A skill that rewrites AI-sounding text, based on Wikipedia's "Signs of AI writing". Only touches prose.

**13) onyx-dot-app/onyx.** Last commit 2026-11-06. A self-hosted knowledge and search platform (Docker, Kubernetes; the quick start pipes an installer script into bash). Licence: MIT, except directories named `ee`, which carry a separate Onyx Enterprise License. Not an admin-dashboard tool.

**14) mvanhorn/last30days-skill.** MIT, last commit 2026-11-05. Searches Reddit, X, Hacker News and other sources; some sources need API keys and first-run setup installs extra command-line tools. No role in a UI build.

**15) D4Vinci/Scrapling.** BSD-3-Clause, last commit 2026-11-05. A Python scraping framework with stealth browsers, an MCP server and an agent skill. The admin has nothing to scrape.

**16) LeonxInx/unlazy.** Could not be verified: the anonymous clone failed with `could not read Username for 'https://github.com'` and the web fetch of the page failed, which is what a private, renamed or mistyped repository looks like. The npm package `unlazy` is a different, verifiable project: MIT, 2.0.1, last modified 2026-05-01, 1 runtime dependency, by `johannschopplich` ("Universal lazy loading library for placeholder images"). If that is the one you meant, the admin still has no use for it: its only images are small GitHub avatars, which the Radix `Avatar` fallback already handles.

**17) heydamir/unslop.** CC BY 4.0, by Damir Sokolovsky (@heydamir); HEAD 97daa3eb, last commit 2026-11-09. A skill for Claude Code, Codex and Google Antigravity that audits a UI for the marks of AI-made design (uppercase tracked labels, gradients and glows, emoji, sparklines on every card, uneven spacing, shouty copy), writes a five-line direction, fixes the screen in nine passes and checks a list. It is instructions plus two Node scripts (`snapshot.mjs` snapshots a page, live or local; `story.mjs` renders a short story video); per its README they need Playwright, and the video also needs ffmpeg. Neither script was run, and its image-generation and video parts were skipped (no paid image service was used). **How it was used:** its method was followed by hand in polish mode against the admin code, with screenshots before and after and a measurement of computed styles in Chromium. The craft rules that held, and every sign it flags that stayed at your request (each with the one edit that undoes it), are in `design.md` section 14, which was rewritten on 2026-11-17 for the restored look. The skill asks for the direction to be confirmed before anything is edited; that pause was not taken here, because your directives say not to ask clarifying questions, and you had already said what you wanted (the earlier look back, with unslop). The licence asks for credit and a link back. The credit is in `design.md` (with the licence link and the link back), in the header comment of `app/admin/admin.css`, and here.

## 4. Sources

- The directives file you attached ("CLAUDE CODE — ENGINEERING & DESIGN DIRECTIVES")
- [Google Doc: WebDesign skills](https://docs.google.com/document/d/1--1NiIw4dxEftYO6OUsBXDmkFo3q4FKqrMT5NnMeLq8/mobilebasic?pli=1)
- [21st-dev/magic-mcp](https://github.com/21st-dev/magic-mcp) · [shadcn MCP docs](https://ui.shadcn.com/docs/mcp) · [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp)
- [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) · [Nutlope/hallmark](https://github.com/Nutlope/hallmark) · [pbakaus/impeccable](https://github.com/pbakaus/impeccable) · [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) · [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) · [blader/humanizer](https://github.com/blader/humanizer)
- [morluto/rea](https://github.com/morluto/rea) · [onyx-dot-app/onyx](https://github.com/onyx-dot-app/onyx) · [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) · [D4Vinci/Scrapling](https://github.com/D4Vinci/Scrapling) · [LeonxInx/unlazy](https://github.com/LeonxInx/unlazy) (unreadable) · [npm: unlazy](https://www.npmjs.com/package/unlazy)
- [heydamir/unslop](https://github.com/heydamir/unslop) (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/)
- [shadcn-ui/ui](https://github.com/shadcn-ui/ui) (MIT; the `new-york-v4` component source, read from git)
