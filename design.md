# OSHunt admin: design

The single source of truth for how the admin looks and behaves. Updated 2026-11-19 for the rebuild that brought the owner's earlier admin look back, on real shadcn/ui, with unslop applied for craft. It is implemented by three things: `app/admin/admin.css` (scoped tokens and the few classes utilities cannot express), `components/admin/kit.tsx` (the admin's own wrappers) and `components/admin/ui/*` (19 shadcn/ui components, section 15). When the code and this file disagree, fix one of them in the same commit.

## 1. Purpose and constraints

- A private console for one person. The only way in is the heart on the public page, then ID and password (`docs/ADMIN_HANDOFF.md`). Nothing links to it. Without the cookie, `/admin` and `/admin/login` answer like any missing page.
- It may be shown on a screen share. No secret ever reaches the screen: no API key, token, password, URL, or text a provider wrote (the router's own short wording is shown instead). No screen looks broken when data is missing.
- Foundation: real shadcn/ui. Nineteen components are copied from the shadcn `new-york-v4` source into `components/admin/ui` and bound to scoped variables (section 15), over Radix (the unified `radix-ui` package). The project's `app/globals.css` keeps its shadcn theme in a plain `:root` block with no `@theme`, so stock colour utilities such as `bg-primary` emit no CSS here. That is why the copies read variables, and why admin code never writes those utilities.
- Look: the owner's earlier admin, restored from four screenshots: tinted stat tiles with a sparkline, centred chart-card titles, the Growth tabs, API-call chips, a sidebar and sticky top bar on desktop, a bottom bar on phones, provider cards on the LLM page. Palette and fonts are his: near-black `#090909`, lime `#a8ff3e`, Outfit and JetBrains Mono.
- Craft: type, spacing, icons and motion follow unslop (section 14). Where the restored look keeps something unslop flags, it is listed in section 14 with a one-line revert.

## 2. Principles

1. **One entity, one colour, everywhere.** Users are lime, paid accounts gold, GitHub cyan, LLM violet, actions light grey. Lime is also the brand: primary button, focus ring, active navigation, selected range.
2. **Status is colour, icon and word.** Colour never carries meaning alone.
3. **Quiet depth.** Surfaces are three steps with 1px lines. The decorations that remain (the hue wash on tiles, the sparkline and its end dot, the faint dot grid and colour pools) take no pointer events, never move, and use no blur, glow or text shadow.
4. **Numbers first.** Tabular figures, round axis values. Every chart has its numbers in words and in a table twin.
5. **Honest states.** Loading, empty, partly connected and failed are all designed. Each says what is wrong and what to do. Never a blank panel, never an invented number.
6. **Mobile first.** Designed at 320px. No horizontal page scroll at any width.
7. **Calm motion.** Nothing moves unless it explains a change (section 9).
8. **No global "recent activity" list.** Activity is shown per account (in the account sheet) and as a chart, never as a site-wide feed.

## 3. Tokens

All custom properties are defined once in `app/admin/admin.css` on `.osa-root, body.osa-body` (Radix portals render under `<body>`, outside `.osa-root`). Ratios are WCAG 2 contrast against the page `#090909` and the panel `#0f0f10`, calculated from these values.

| Token | Value | Use | Contrast (page / panel) |
|---|---|---|---|
| `--osa-page` | `#090909` | page background (`scope.tsx` also sets it on `<html>`, so iOS overscroll is dark) | |
| `--osa-panel` | `#0f0f10` | cards and panels | |
| `--osa-raised` | `#161617` | row hover, raised items | |
| `--osa-popover` | `#1a1a1c` | sheet, dialogs, command menu | |
| `--osa-line` | `rgba(255,255,255,.09)` | hairlines | |
| `--osa-line-strong` | `rgba(255,255,255,.16)` | control borders | |
| `--osa-grid` | `rgba(255,255,255,.07)` | chart grid | |
| `--osa-ink` | `#ededee` | primary text | 17.0 / 16.4 |
| `--osa-ink-2` | `#b4b4b8` | secondary text | 9.6 / 9.3 |
| `--osa-ink-3` | `#8f8f96` | labels, captions | 6.2 / 6.0 |
| `--osa-ink-4` | `#6b6b72` | decoration only, **never text** | 3.8 / 3.6 |
| `--osa-lime` | `#a8ff3e` | brand, users, primary actions, focus | 16.2 / 15.5 |
| `--osa-lime-ink` | `#0b1200` | text on lime | 15.5 on lime |
| `--osa-lime-soft`, `--osa-lime-line` | `rgba(168,255,62,.12)`, `.3` | selected tint, accent border | |
| `--osa-gold` | `#ffc15e` | paid accounts | 12.4 / 11.9 |
| `--osa-github` | `#1aa1c9` | GitHub API calls | 6.6 / 6.4 |
| `--osa-llm` | `#7740ea` | LLM API calls (marks only: icons, bars, dots, swatches; never text) | 3.5 / 3.4 |
| `--osa-actions` | `#dfe2df` | actions series | 15.3 / 14.7 |
| `--osa-plan-1` to `-5` | `#ffc15e`, `#f4894b`, `#e5607f`, `#bf4a7d`, `#8c4f96` | paid plans, largest first (marks only) | 12.4, 8.1, 6.0, 4.3, 3.5 on the page |
| `--osa-good` | `#4cd98a` | healthy | 11.0 |
| `--osa-warn` | `#fab219` | needs a look | 10.9 |
| `--osa-serious` | `#ec835a` | serious | 7.6 |
| `--osa-bad` | `#d03b3b` | failure fill and border (white text on it: 4.8) | 4.1 |
| `--osa-bad-text` | `#ff7b7b` | failure text | 7.9 |

Why the plan ramp is warm: lime, cyan and violet already mean accounts, GitHub and LLM, so paid plans take the warm family.

**shadcn semantic tokens** (what the generated components read), defined on the same selectors and mapped to the admin tokens: `--background` = page, `--foreground` = ink, `--card` = panel, `--popover` = popover, `--primary` = lime, `--primary-foreground` = lime-ink, `--secondary` and `--muted` = raised, `--muted-foreground` = ink-3, `--accent` = `#1e1e20`, `--destructive` = bad, `--border` = line, `--input` = line-strong, `--ring` = lime.

**Radii.** Cards 24px (`--osa-radius-lg`, written `rounded-3xl`), buttons and inputs 12px (`rounded-xl`), small buttons 10px, notices and dialogs 16px (`rounded-2xl`), the range switch 12px with 3px padding and 9px inner buttons (inner = outer minus padding), pills 999px, phone bottom sheet 16px top corners.

**Pinned corner scale.** Tailwind's `rounded-*` classes read `--radius-*`, and the owner's `app/globals.css` redefines those site-wide as `calc(var(--radius) * n)` (his `xl`, `2xl` and `3xl` are 14, 18 and 22px). Left alone, the admin drew 22px cards, 18px notices and 14px buttons, and the 9px inner button of the range switch was no longer concentric. `admin.css` therefore sets `--radius-xs` to `--radius-4xl` to Tailwind's own values (2, 4, 6, 8, 12, 16, 24 and 32px) on the admin scope, and the numbers above are what Chromium draws (section 12). The pin holds while the site's radius lines stay in a plain `:root` or in a non-inline `@theme`. Inside `@theme inline` Tailwind writes `calc(var(--radius) * 1.4)` straight into each class and the pin is bypassed (checked by compiling the three forms); the corners would then become 22, 18 and 14px again, nothing would break, and section 13 says what to change.

**Sizes.** Gutter `clamp(14px, 3.4vw, 32px)`. Sidebar 248px. Phone bottom bar 64px (`--osa-bar-h`). Main column at most 1480px, centred, with safe-area insets.

## 4. Type

- **Outfit** for interface text, **JetBrains Mono** for chart axes, the GitHub name and similar readouts. The admin reads the project's `--font-sans` and `--font-mono` and falls back to system stacks, so it never waits for a font and never loads one itself.
- Measured in Chromium over Overview, Accounts, the account sheet, LLM and the command menu (1,430 text elements at 1440px, a similar census at 390px): weights **400, 500 and 600 only**; sizes 11, 12, 13, 14, 15, 16, 17, 18, 22, 26, 34, 38 and 54px (the page title and tile figures are fluid, so other widths give in-between values; the Not connected word on a tile is 19px).

| Role | Size, weight, tracking |
|---|---|
| Page title | `clamp(26px, 3.2vw, 34px)`, 600, -0.03em |
| Tile figure | 28 to 33px on phones, 36px from 640px, 38px from 1280px; the first tile is larger (48px, 54px from 1280px); 600, -0.035em, tabular |
| Card title | 16px, 600, -0.012em |
| Body | 15px at the root; 14px for labels and table text; 13px for notes; 12px for captions and counts |
| Label (`.osa-cap`) | 11px, 500, +0.06em, uppercase: provider-card fields, the LLM stat strip and the provider state chips only |
| Chart axis text | 11px mono, the smallest text anywhere |

- Numbers use `tabular-nums` (`.osa-num`, tile figures, chart tooltips) so columns and live-updating values do not jitter.
- Form fields are 16px on phones (stops iOS zooming into them) and 14px from 768px.
- Router wording arrives in capitals ("INVALID OR DELETED API KEY"); `headline()` in `components/lib/admin/llm.ts` turns it into a sentence. Never show shouting capitals from a provider.

## 5. Layout

**Shell.** Below 1024px: a bottom bar with Overview, Accounts, LLM and Sign out, a lime rail above the active section, and a red count on LLM when something needs the owner. From 1024px: a 248px sidebar instead (brand with an Admin tag, the three items, a lime rail on the active one, an Owner / Signed in card, Sign out). On every width a sticky top bar holds the brand (phones only), the screen title (desktop only), the search button "Search accounts and actions" (with a `Ctrl K` hint from 640px) and the sync pill. A skip link jumps to `#main`.

**Sync pill.** "Synced 12s ago", "Updating", "Offline" or "Out of date", with a status dot; the words are always there. Pressing it refreshes.

**Overview.**
- Page head: the title, one sentence of totals, and the range switch (24h, 7d, 30d, 6m; the selected option is filled lime). The contract's own labels 1D, 1W, 1M, 6M stay in `RANGE_META` and the command menu's search words.
- A notice only when something needs the owner (a provider at its limit, a failing router).
- Four tiles: Total users (lime, the first and larger one), Paid users (gold), GitHub API calls (cyan), LLM API calls (violet). Two columns below 1280px; from 1280px the first tile is 1.35 times the width of the others in one row. Each tile has an icon, a label, a figure, a change chip with its reference ("vs prior 7 days") and a sparkline that ends in a dot. A tile that opens Accounts is a `<button>`.
- A strip of four more numbers, labelled "More numbers" for screen readers: Active, Actions, Onboarded, Blocked (Blocked opens the blocked accounts). Two columns, four from 1024px.
- Then four cards in DOM order: Growth, API calls, Plans, LLM glance. One column below 768px. From 768px two columns, with Growth and API calls across the full width. From 1280px a 12-column grid, packed densely: Growth and API calls take 8 columns, Plans and the LLM glance take 4. If the subscription table cannot be read, Plans is left out and the others widen.

**Accounts.** One panel: title and count, filter (All, Active, Blocked, and Paid when billing is connected), sort (Newest, Last seen, Most active), a search field ("Search name, e-mail or GitHub"). From 1280px a table; below it one card per account (a table's six columns need about 930px and the sidebar plus gutters leave less below 1280px). 50 rows at a time. Opening an account shows the sheet: 480px from the right at 768px and wider, a bottom sheet (up to 88dvh) below. The sheet holds who they are, their GitHub (live), this account's own activity (newest first), and Block or Unblock, which always asks first and writes an audit row.

**LLM.** A notice when something needs the owner. The router panel: a line saying how requests are routed, a stat strip (Calls 24 h, Failed, Tokens in / out, Requests saved), then one card per provider in a grid of 1 to 5 columns (`repeat(auto-fill, minmax(min(100%, 256px), 1fr))`), worst first. A card has a state dot, the name and an uppercase state chip, a one-sentence summary, a box with what to change when something is wrong, the MODEL, KEY and USAGE fields, a LIMIT meter, and a Details drawer (full model name, 24-hour calls, failures, average time, tokens, last call, and the names of the `.env` variables to edit; never their values).

Spacing between cards and tiles is 16px, 20px from 1280px (tiles on phones are 10px apart, provider cards 12px).

## 6. Components

Classes are in `app/admin/admin.css`; the React wrappers are in `components/admin/kit.tsx`. Every wrapper sits on a shadcn component from `components/admin/ui`.

| Component | Built from | Notes |
|---|---|---|
| Panel (`Panel`, `PanelHead`, `PanelBody`) | shadcn Card | 24px radius, panel surface, 1px line, no shadow. The only container. |
| Button | shadcn Button | variants default, primary (lime), ghost, danger, danger-solid; sizes 40px, small 32px, icon 40px; at least 44px (small 40px) on touch screens. One primary per view; destructive actions confirm. |
| Range switch, quiet switches | shadcn ToggleGroup (single choice) | the range switch fills the selected option lime; quiet switches (filter, sort) use one surface step and a 1px line |
| Growth tabs | shadcn Tabs | Users, Paid, Signups, Actions |
| Stat tile | `.osa-tile`, `Tile` in `overview.tsx` | a hue wash, an icon, a label, a figure, a change chip, a sparkline |
| Chip | shadcn Badge | tones neutral, lime, good, warn, serious, bad, mute; always an icon (12px) or words, never colour alone |
| Notice | shadcn Alert | tones info, warn, bad; `role="alert"` for failures, `role="status"` for the rest; never a toast for something the owner must read |
| Meter | shadcn Progress | neutral until 80%, amber from 80%, red at 100%; the fill is moved with a transform, never a width; the number is always printed next to it |
| Accounts table | shadcn Table | from 1280px; the chart "Table" twins use it too |
| Account sheet, drawer | shadcn Sheet | focus is trapped and returns to the row that opened it |
| Command menu | shadcn Dialog and a custom list | Ctrl or Cmd + K; jump to a screen, a provider or an account, change the range, refresh, sign out. No `cmdk`. |
| Confirm | shadcn AlertDialog | Block and Unblock |
| Details on a provider card | shadcn Collapsible | |
| Skeleton | shadcn Skeleton | the same size as the content it stands for |
| Avatar, Input, Label, Kbd | shadcn | |

**Icons** are lucide with a 1.5 stroke (set once in `admin.css` for every `svg[stroke="currentColor"]`), decorative (`aria-hidden`) unless they stand alone. Measured sizes: 16px in the content and buttons, 20px in the navigation, 12px inside chips, 14px on the phone tile icons. lucide v1 removed brand icons: never import `Github`; use `FolderGit2`.

## 7. Charts

Recharts 3 through shadcn's chart wrapper (`ChartContainer`, `ChartTooltip`, `ChartTooltipContent`). Shared rules: a dashed horizontal grid only (`3 4`), no vertical grid, no tick marks, the x axis line only, no y axis line, y ticks from `niceTicks()` (round numbers, at most four intervals), 11px mono tick labels in `--osa-ink-3` (written explicitly in the tick props: recharts 3 does not match shadcn's tick selector, and its default grey is 3.3:1), `isAnimationActive={false}` everywhere.

- **Growth.** A centred title block over four tabs: Users (lime), Paid (gold), Signups (lime), Actions (light grey). An area chart: a 2px line, a fill fading from 30% to nothing, a dot on the newest point (and on the hovered point), and a tooltip with the date and the number. Height 220px on phones, 270px from 640px. Buckets: 24 hourly (24h), 7 daily (7d), 30 daily (30d), 26 weekly (6m), in the viewer's time zone. The footer says what one point is.
- **API calls.** Stacked bars, GitHub cyan under LLM violet. Under the chart, chips for the providers used: "provider / model  count", up to eight, most used first, then an amber-to-red "Failed N" chip when any call failed. The footer reads "+N vs the period before" (or "No change") with a link to the LLM page. The chips show the provider and model recorded on each call, not the current configuration.
- **Plans.** A donut of paid accounts by plan on the warm ramp, with the conversion percentage in the centre and a legend.
- **Tile sparklines.** The line brightens toward the newest value and ends in a dot. Decorative (`aria-hidden`): the tile's words carry every number. With no data it is a faint flat line. Gradients use `gradientUnits="userSpaceOnUse"`, because a bounding-box gradient on a perfectly flat line paints nothing.
- **Text alternatives.** Each chart has `role="img"` with a label that states the unit, the window and the total, and a **Table** button that shows the same numbers as a real table. Failed or missing data shows a message in place of the chart, never an empty axis.

## 8. States

| State | What the person sees |
|---|---|
| Loading | skeletons shaped like the content |
| Refreshing | content stays; the sync pill says "Updating"; charts dim; no spinner over data |
| Empty | a short statement that says why ("Nobody signed up in this period") and, where there is one, the next step |
| Not connected | a table or service the server cannot read shows "Not connected" on that tile, card or panel only; the rest keeps working; Plans is left out when the subscription table cannot be read |
| Failed | nothing loaded yet: a failure notice with **Try again**. A refresh or range change failed: a warning notice with **Try again**, and the last good numbers stay on screen |
| Offline or tab hidden | polling pauses and resumes by itself; the sync pill says "Offline" or "Out of date" |
| Session ended (401) | the console is replaced by a "Session ended" screen that says to use the footer heart again; no data from the dead session stays on screen |
| Blocked account | a notice at the top of the account sheet |
| Unsaved change failed | the optimistic change rolls back and says "Not saved" |

## 9. Motion

- **One curve**, `cubic-bezier(0.22, 1, 0.36, 1)` (`--osa-ease`). Durations: 150ms for hover, press and selection (`--default-transition-duration`); 200ms for dialogs; 300ms for the sheet and the usage meter fill.
- Only colour, background, border, text-decoration colour, opacity and transform animate. Never width, height, or `all`. The meter fill is moved with a transform.
- The sheet, the command menu, the confirm dialog and their overlays enter and leave with shadcn's own animations (`tw-animate-css`: opacity, scale and slide only). Their curve and property list are set by one unlayered rule in `admin.css`, so they use the same curve and only opacity and transform: sheet 300ms, dialogs 200ms, overlays 150ms (measured).
- Loops exist for loading only: the skeleton and the sync dot pulse while updating, spinners turn. There are no entrance animations on page content, no count-up numbers, no hover scale, no parallax, no pointer-following light.
- `prefers-reduced-motion: reduce` sets every animation and transition in the admin and its portals to about 0ms and turns off smooth scrolling (checked by emulation in the browser flow).

## 10. Accessibility rules

- Contrast: text at least 4.5:1 on its background (values in section 3). `--osa-ink-4` is never text; series colours go on marks only.
- Focus: shadcn parts keep their own 3px ring (`--ring`, lime, at 50%) plus a solid lime border; everything else gets a 2px lime outline with 2px offset (`.osa-root :is(a, button, [tabindex]):focus-visible`). A ring, not a glow.
- Targets: at least 24 by 24 CSS px everywhere (checked at 320, 390, 768, 1024, 1440, 1920 and 2560px). Buttons are 40px (32px small); touch screens get 44px (40px small).
- Names: a control's accessible name contains its visible text, so voice control works (WCAG 2.5.3). Example: the search button is named "Search accounts and actions Ctrl K", with a literal space between the words and the key hint. Decorative avatars and icons are `aria-hidden`.
- Scrollable regions are focusable and labelled (the account sheet body is `role="region"` with `tabIndex=0`).
- Dialogs trap focus and return it to what opened them (`useRestoreFocus` when there is no Radix Trigger).
- Status is never colour alone. Charts have a text label and a table twin.
- Forced-colours mode: borders use `CanvasText`; the selected range option and the navigation rail use `Highlight`. Written in CSS, never run.
- Notices announce themselves (`role="alert"` or `role="status"`). Every failed sign-in reads the same: "Those details did not match."

## 11. Do and don't

- Do put new colours in the token block first. Don't write a hex value in a component (three exceptions are listed in section 14).
- Do use the wrappers in `kit.tsx` and the copies in `components/admin/ui`. Don't import the site's own `components/ui/*` into the admin, and don't run `npx shadcn add` into the admin folder (section 15).
- Do write colours as `bg-[color:var(--osa-panel)]` or `border-[color:var(--osa-line)]`, with the type hint. Don't use `bg-primary`, `text-muted-foreground` or `border-border`: they emit nothing in this project.
- Do print the number next to every meter and chart. Don't rely on bar length.
- Do show a real reason when data is missing. Don't show zeros that are really "unknown".
- Do give every change a reference ("+20% vs prior 7 days").
- Do keep one colour per entity. A new series gets a colour that is not lime, gold, cyan or violet.
- Do keep type on the measured scale (section 4). Don't add a weight above 600 or a new uppercase label.
- Do animate only colour, background, border, opacity and transform, on `--osa-ease`.
- Don't add glows, blur, glass, gradient text, count-up numbers or pointer-following lights.
- Do keep spacing on the 4px grid in new code. The half-steps that exist are listed in section 14.
- Don't put keys, tokens, URLs, secrets, raw provider responses or stack traces on screen. Provider text is shown as the router's own short wording.
- Do import only `components/lib/admin/contract.ts` from browser files. Don't import `db.ts`, `session.ts`, `credentials.ts` or anything else server-side.
- Don't import lucide's `Github`; use `FolderGit2`.

## 12. What has been checked

Run in a sandbox against a stand-in database (PGlite instead of Neon), with made-up data, in Chromium only. All of it was run on the final files:

- Typecheck, lint and a production build: no errors. 39 of 39 node tests pass (router patches, limit e-mails, SQL, degraded databases, accounts, usage, sign-in).
- A 20-step browser flow passes: hidden entry, sign-in, cookie flags, every range, the provider chips against the API, the chart tooltip, search and filter, block and unblock with confirmation, Escape returning focus to the row, the Blocked tile following a block, Ctrl+K, a deep link, reduced motion, sign out, an expired session, and a clean console.
- axe-core (WCAG 2.0 A and AA, 2.1, 2.2 AA and best-practice rules): no violations on Overview, Accounts, LLM, the account sheet, the command menu and the login page, at 390px and at 1440px (12 reports).
- No horizontal overflow and no interactive element under 24 by 24px at 320, 390, 768, 1024, 1440, 1920 and 2560px (29 checks).
- A database without the `ApiUsage`, `ApiProvider` and `Subscription` tables, and one with no rows, show their "Not connected" and empty states with no console errors and no overflow.
- Computed styles read back from the browser (section 14 lists the numbers) and a rendered-pixel contrast check of every text box: no failure at 1440px. At 768px and 390px the few flags were measurement artefacts that were inspected (a fixed bottom bar's lime rail over the edge of one box, screen-reader-only text). Both were run again on the final files.
- Corner radii read back from Chromium with the owner's real `globals.css` in place: cards 24px, notices, dialogs and the phone bottom sheet 16px, buttons, inputs, nav buttons and the range switch 12px, small buttons 10px, the range switch's inner buttons 9px. Before the pin in section 3 the same run drew 22, 18 and 14px.

Not checked: Safari and Firefox, real phones and tablets, a screen reader by hand, forced-colours mode, a real Neon database and the Prisma engine, real LLM providers, the live GitHub path, hundreds of accounts, the new provider-and-model query on real Postgres (only PGlite), shadcn's entrance animations inside the owner's own build (they come from `tw-animate-css`, which his `globals.css` imports), and the admin inside the owner's actual project.

## 13. Changing the design

1. Change the token or class in `app/admin/admin.css`, or the wrapper in `components/admin/kit.tsx`.
2. Update this file in the same commit.
3. Run `npx tsc --noEmit`, lint, `next build`, then look at the three screens at 390px and 1440px wide.
4. Check anything new against section 14: uppercase labels, extra weights, off-grid spacing, icons of another size, a change without a reference, a second accent, a new colour for an existing entity.
5. If the site's `--radius-*` lines ever move into `@theme inline` (the way shadcn's own init writes them), the pinned corner scale in section 3 stops applying. To keep 12, 16 and 24px, replace the `rounded-*` classes under `components/admin/` with fixed values (`rounded-[12px]`, `rounded-[16px]`, `rounded-[24px]` and so on, or the `--osa-radius` variables), then read the corners back from the browser.

## 14. Direction and the unslop audit

Credit, as its licence asks: **unslop** by Damir Sokolovsky (@heydamir), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), https://github.com/heydamir/unslop. It is a set of instructions for Claude, not a package, so nothing was installed and none of its scripts were run. Its method was followed by hand: keep the brand and the features, fix what the audit finds.

How the two passes relate. The first pass audited the admin and produced a flat, quiet, sentence-case look. The owner then sent four screenshots of his earlier admin and asked for that look back, with unslop, on shadcn/ui. This pass rebuilt the earlier look. It kept unslop's craft rules where they do not fight it, and it wrote down every sign unslop flags that stayed because the look needs it.

### Direction

- **Product.** A private console where one person checks signups, API usage and LLM provider health, and can block an account.
- **Character.** Dense, tactical, night-shift.
- **World.** An instrument panel at night: graphite surfaces, tinted instrument tiles, lime as the brand light.
- **Moments.** The Overview tiles with their sparklines, and the red or amber notice that appears only when a provider needs the owner.
- **Signature.** The lime-filled range switch under the page title, and the provider cards.

### What was restored from the screenshots

Tinted KPI tiles with a sparkline and end dot; centred chart-card title blocks with left-aligned words; the Growth tabs (Users, Paid, Signups, Actions); the API-calls bars with "provider / model count" chips and a Failed chip; the sidebar with a sticky top bar holding "Search accounts and actions" and the "Synced Ns ago" pill; the mobile bottom bar with a lime rail; the LLM router card with a grid of provider cards, uppercase MODEL, KEY and USAGE labels and uppercase state chips; the lime-filled range switch; the faint dotted dark background; cards of about 24px radius.

### Craft rules that hold (measured in Chromium)

| Rule | Result |
|---|---|
| Type scale | weights 400, 500, 600 only; sizes as in section 4 |
| Tabular figures | on every number |
| One easing | `cubic-bezier(0.22, 1, 0.36, 1)` on all 487 transitions measured |
| Durations | 150ms (473), 300ms (13), 200ms (1) on transitions; entrances as in section 9 |
| What may animate | colour, background-color, border-color, text-decoration-color, opacity, transform; no `all`, no width or height |
| Icons | stroke 1.5 on all 195 measured: 154 at 16px, 20 at 20px (navigation), 20 at 12px (chips), 1 at 14px (5 at 390px) |
| Hover | 150ms |
| Copy | no emoji, exclamation marks, italics or greeting and hype words (static scan: 0 of each); no trailing period on short strings; a reference beside every change |
| Loops | loading only |

### Signs kept on purpose, at the owner's request

Each is a taste decision. Each is undone by one edit.

1. **Gradient washes on the stat tiles.** Revert: delete the `background-image` rules on `.osa-tile` and `.osa-tile[data-hero]` in `app/admin/admin.css`.
2. **Sparkline with an end dot on each tile.** Revert: remove `<Sparkline>` from `Tile` in `components/admin/overview.tsx`.
3. **Weight 600 on headings and figures.** Revert: use 500 in `.osa-pagehead h1`, `.osa-card-title`, `.osa-tile-value` and the `font-semibold` classes.
4. **Tight negative tracking on headings and figures** (-0.01em to -0.035em). Revert: remove `letter-spacing` from the same rules and from `.osa-brand`.
5. **Uppercase labels** (`.osa-cap`, +0.06em, on 116 elements: provider-card fields, the LLM stat strip, state chips). Revert: remove `text-transform` and `letter-spacing` from `.osa-cap` and the state chip.
6. **Dot grid and three faint colour pools behind the page.** Revert: delete `.osa-root::before` and `.osa-root::after`.
7. **Lime-filled selected range option.** Revert: use `variant="quiet"` for the range switch in `overview.tsx`.
8. **Centred chart-card title blocks.** Revert: remove `.osa-titleblock` and the centring on the card headers in `charts.tsx`.
9. **Range switch reads 24h, 7d, 30d, 6m** while the contract labels stay 1D, 1W, 1M, 6M. Revert: use `RANGE_META[r].label` in `RANGE_OPTIONS` (`overview.tsx`).
10. **Sync pill refreshes when pressed.** Revert: remove the `onClick` from the pill in `console.tsx`.
11. **Provider grid up to five columns with truncated model names** (the full name is in Details). Revert: raise the `256px` in `.osa-llm-grid`.
12. **The chart tooltip keeps shadcn's `shadow-xl`**, the only drop shadow left. Revert: replace it with `shadow-none` in `components/admin/ui/chart.tsx`.
13. **Three hex values outside the token block:** hover shades `#bcff6a` and `#e04a4a` in `kit.tsx`, and `#090909` in `scope.tsx`. Revert: move them into tokens.
14. **Entrance animations on the sheet and dialogs** (shadcn's, bound to the one curve). Revert: remove the unlayered rule at the end of `admin.css` and the `animate-in` classes in the copies.
15. **Half-step spacing** (6, 10 and 14px: about 45 classes such as `gap-1.5`, `px-2.5`, `py-3.5`). About half come from shadcn's own source (the chart tooltip, tabs, button, toggle). The rest are in the chip, chart-card and provider-card gaps of the restored look. Revert: change them to the neighbouring 4px step.

### Dropped from the earlier look

Glows, the pointer-following spotlight, glass blur, gradient text and count-up numbers.

### Static scan (`app/admin` and `components/admin`)

0 emoji, 0 exclamation marks, 0 italics, 0 hype words. 21 gradient lines (the tile washes, the sparkline, the chart fills, the dot grid mask), all decorative. Three `box-shadow` rules in `admin.css`, each a ring that draws a line. Not measured: row heights and optical alignment, which were judged from screenshots.

## 15. shadcn/ui foundation

- **What.** Nineteen files in `components/admin/ui/`: alert-dialog, alert, avatar, badge, button, card, chart, collapsible, dialog, input, kbd, label, progress, sheet, skeleton, table, tabs, toggle-group, toggle (toggle stays because toggle-group imports it). All are used: `kit.tsx` wraps alert, alert-dialog, avatar, badge, button, card, input, kbd, label, progress, sheet, skeleton and toggle-group; `charts.tsx` uses chart, table and tabs; `llm-panel.tsx` uses collapsible; `command-menu.tsx` uses dialog; `users-panel.tsx` uses table.
- **Source.** The `new-york-v4` registry source, read from a clone of the shadcn-ui/ui GitHub repository (commit `dd41d19e`, 2026-11-11, MIT licence). The shadcn registry website was not reachable from the build sandbox, so the CLI was never run, and `npx shadcn add` was not used.
- **What was changed in each copy.** Four mechanical rules, nothing else: (1) token colour classes (`bg-primary`, `text-muted-foreground`, `border-input`, `ring-ring` and similar) were rewritten to `bg-[color:var(--primary)]` forms that read the scoped variables; (2) `dark:` variants were removed, because the admin is dark only; (3) `transition-all` and bare `transition` were given explicit property lists; (4) `cn` is imported from `@/components/lib/utils`. Structure, Radix parts, `data-slot` attributes and accessibility attributes are as shadcn ships them. External imports are only `react`, `radix-ui`, `class-variance-authority`, `recharts`, `lucide-react` and `@/components/lib/utils`.
- **Scope.** The variables, and the pinned corner scale from section 3, sit on `.osa-root, body.osa-body`. Nothing in the rest of OSHunt is touched: the admin never edits `app/globals.css` or `components/ui/*`, and never imports them.
- **Not used on purpose.** shadcn's Sidebar block: it brings a provider, a cookie and a mobile sheet the admin does not need; the shell is a few CSS rules and one `NavButton`. `cmdk`: the command menu is a custom list inside shadcn's Dialog, so no dependency was added. Tooltip, Separator and ScrollArea: nothing needed them.
- **Dependencies.** None added. `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `recharts` and `lucide-react` are already in the project. The entrance animations rely on `tw-animate-css`, which his `globals.css` already imports. If it were ever removed, the sheet and dialogs should still open and close, only without motion (not tested).
- **To add another shadcn component by hand.** Copy its `new-york-v4` source into `components/admin/ui/`, apply the four rules above, make its colours read the scoped variables (add a mapping to the block in section 3 if it needs a new semantic token), wrap it in `kit.tsx` if the screens need a variant, and add it to the list in `docs/FILE_PLACEMENT.md`.
- **To update one.** Diff the copy against the same file at the commit above, then against the new commit, and carry over only what you want.
