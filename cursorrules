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
