# OSHunt: rules for AI coding assistants

Read PRD.md, architecture.md and design.md before changing anything.

## Scope
- Change only what was asked. Do not refactor nearby code on the way.
- Do not delete files. List them and wait for approval.
- Ask before adding a package, a paid service or a new data model, or changing the architecture.

## Stack
- Next.js 16 App Router, React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui, lucide-react, Prisma, Auth.js v5.
- Server code stays on the server. Keep Prisma out of `middleware.ts`.

## Security (first priority)
- Every route that reads or changes user data checks the session on the server.
- Validate all input. Never put user input into a URL or query without checking its shape.
- Check the quota before the work, charge it after success.
- Never log tokens, passwords, codes or email addresses.
- Secrets live in environment variables. Never write values in code, docs or examples, and never prefix a secret with `NEXT_PUBLIC_`.
- Errors shown to users do not include internal details.

## Honesty
- No invented numbers, testimonials, reviews or features.
- Example data is labelled as an example.
- No link to a page that does not exist.

## Interface
- Use `--os-*` tokens from `components/site/site.css`. No new colours or fonts for one screen.
- 6px corners (4px on small controls). No pill shapes.
- Trending uses amber, never green. Discovery uses sky blue.
- Phones: inputs at least 16px, `min-w-0` / `grid-cols-1` so long names cannot widen the page, no sideways scroll at 320px, `dvh` instead of `vh` for full height.
- Keyboard: everything clickable is a button or link with visible focus.
- Keep copy short and plain.

## Before saying it is done
- Type check passes.
- Try long names, empty results and a 320px screen.
- Say what you could not check.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
