"use client";

// The landing page: markup and styles in one file, scoped under .lp so the navbar and footer keep their own look.
// Layout: a centred hero, one window where each tool can be tried, the steps as a card grid, then the limits.
// Every control is real: what you pick goes into a link that opens that tool already set up. Notes are in design.md.

import Form from "next/form";
import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Coffee, Pause, Play } from "lucide-react";
import HomeNav from "@/components/ui/HomeNav";
import { SUPPORT_LINK } from "@/components/site/config";
import { brandLogo } from "@/components/lib/brand-logos";
import { MAX_PROMPT, parsePrompt, planParts } from "@/components/lib/discovery/prompt";

/* ------------------------------------------------------------------ colour */

type Tone = "lime" | "green" | "sky" | "amber" | "orange" | "rose" | "violet";
type Level = "easy" | "medium" | "hard" | "extreme";
type ToolId = "hunt" | "gitlense" | "discovery" | "trending";

/** Sets --c, the colour an element and its children paint with. Every value is a token declared on .lp. */
const tone = (name: Tone) => ({ "--c": `var(--lp-${name})` }) as React.CSSProperties;

/* ------------------------------------------------------------------ content */

// Name, and the value /hunt reads from ?stack=
const STACKS: [string, string][] = [
  ["JavaScript", "javascript"], ["TypeScript", "typescript"], ["Python", "python"], ["Go", "go"], ["Rust", "rust"],
  ["Java", "java"], ["React", "react"], ["Next.js", "nextjs"], ["Vue", "vue"], ["Django", "django"],
];
const MAX_PICKS = 6; // the same limit Hunt has

const LEVELS: { value: Level; label: string; tone: Tone; tags: [string, string] }[] = [
  { value: "easy", label: "Easy", tone: "green", tags: ["good first issue", "beginner"] },
  { value: "medium", label: "Medium", tone: "amber", tags: ["intermediate", "medium"] },
  { value: "hard", label: "Hard", tone: "orange", tags: ["hard", "advanced"] },
  { value: "extreme", label: "Extreme", tone: "rose", tags: ["expert", "extreme"] },
];

const MARQUEE = [
  "React", "Next.js", "TypeScript", "JavaScript", "Node.js", "Python", "Django", "FastAPI", "Vue", "Svelte", "Angular",
  "Express", "Prisma", "MongoDB", "PostgreSQL", "Go", "Rust", "Java", "Kotlin", "Swift", "PHP", "Ruby", "C#", "C++",
  "Docker", "Tailwind CSS",
];

const TOOLS: { id: ToolId; name: string; tone: Tone }[] = [
  { id: "hunt", name: "Hunt", tone: "lime" },
  { id: "gitlense", name: "GitLense", tone: "green" },
  { id: "discovery", name: "Discovery", tone: "sky" },
  { id: "trending", name: "Trending", tone: "amber" },
];

const SORTS = [
  { value: "best-odds", label: "Best merge odds", hint: "Outside PRs merged most often" },
  { value: "fastest-merge", label: "Fastest merge", hint: "Outside PRs merged soonest" },
  { value: "unassigned", label: "Unassigned first", hint: "Nobody is working on it yet" },
  { value: "bounty", label: "Biggest bounty", hint: "Largest stated amount first" },
];

const READERS = [
  { id: "explorer", name: "Explorer", who: "New to this stack.", text: "Plain English, every term explained, every command spelled out." },
  { id: "architect", name: "Architect", who: "Comfortable with code.", text: "How the repo is organized and what to know before changing it." },
  { id: "veteran", name: "Veteran", who: "Done this before.", text: "Trade-offs, risks and the parts a quick skim would miss." },
];

const REPOS = ["vercel/next.js", "django/django", "sveltejs/svelte"];

const EXAMPLES = [
  "rust cli tools with 1k+ stars",
  "good first issues in go, updated this month",
  "self-hosted notion alternative in typescript",
];

const TREND_SORTS = [
  { value: "stars", label: "Stars", order: "most stars first" },
  { value: "pace", label: "Growth", order: "most stars per day first" },
  { value: "forks", label: "Forks", order: "most forks first" },
  { value: "issues", label: "Open issues", order: "most open issues first" },
  { value: "pushed", label: "Last updated", order: "latest push first" },
];

// The path from a search to a pull request, in order. Each card shows the visual at the same position in <Steps>.
const STEPS: { tool: string; tone: Tone; href: string; link: string; title: string; text: string }[] = [
  {
    tool: "Hunt",
    tone: "lime",
    href: "/hunt",
    link: "Open Hunt",
    title: "Find an issue for your stack",
    text: "Filter by any of 146 technologies, with difficulty read from each issue's own labels.",
  },
  {
    tool: "Hunt",
    tone: "lime",
    href: "/hunt",
    link: "Check issues in Hunt",
    title: "Check it can get merged",
    text: "Before you claim it, see if the repo merges outside pull requests and if someone is on it.",
  },
  {
    tool: "GitLense",
    tone: "green",
    href: "/gitlense",
    link: "Open GitLense",
    title: "Read the repo first",
    text: "GitLense parses code in 11 languages and writes a briefing for your level.",
  },
  {
    tool: "Hunt",
    tone: "lime",
    href: "/hunt",
    link: "Draft one in Hunt",
    title: "Ask before you start",
    text: "Draft a short comment for the issue, edit it, and post it on GitHub yourself.",
  },
  {
    tool: "GitHub",
    tone: "violet",
    href: "/howitworks",
    link: "Read the full guide",
    title: "Open a small pull request",
    text: "Fork, make the change and open it. OSHunt never sends it for you.",
  },
];

// What Hunt tells you about an issue before you claim it
const CHECKS = [
  ["Merge odds", "How often outside pull requests got merged recently."],
  ["Merge speed", "How long those merges took."],
  ["Assignee", "Whether someone is already assigned."],
  ["Comments", "Whether someone already asked to take it."],
  ["Bounty", "The stated amount. Confirm it is still open."],
];

const ROADMAP: [string, string][] = [
  ["Setup", "Fork and clone, install, run it once"],
  ["Find", "Pick an issue, find the code"],
  ["Build", "Make the change, test and lint"],
  ["Ship", "Open the pull request, review and merge"],
];

// Free-tier limits, as set in components/lib/quota.ts
const ALLOWANCE: { name: string; total: number; tone: Tone }[] = [
  { name: "GitHub reads", total: 15, tone: "sky" },
  { name: "AI answers", total: 5, tone: "violet" },
];

const COUNTS = [
  "A search in Hunt or Discovery",
  "A search you type in Trending",
  "Opening a repo in Discovery or Trending",
  "A GitLense briefing, file explanation or chat answer",
  "A Draft proposal in Hunt",
];
const DOES_NOT_COUNT = ["Popular and New lists in Trending", "Your bookmarks", "Your dashboard"];

const NEVER = [
  "Comments, opens issues or sends pull requests for you",
  "Asks for your private repositories",
  "Changes anything on your GitHub account",
];

/* ------------------------------------------------------------------ helpers */

const huntHref = (picks: string[], level: Level, sort: string) => `/hunt?stack=${picks.join(",")}&level=${level}&sort=${sort}`;

/** Takes what GitLense takes (owner/repo, an SSH remote or a repo, issue or pull request link) and returns a full link. */
function toGithubUrl(raw: string) {
  const found = raw.trim().match(/^(?:git@github\.com:|(?:https?:\/\/)?(?:www\.)?github\.com\/)?([a-z0-9][a-z0-9-]{0,38}\/[\w.-]{1,100})(\/(?:issues|pull)\/\d+)?(?:[/?#].*)?$/i);
  return found ? `https://github.com/${found[1]}${found[2] ?? ""}` : "";
}

// Blocks fade up the first time they are scrolled to. They are hidden only after the page has loaded and only if they
// are below the screen, so nothing is ever blank without JavaScript.
function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = root.current;
    if (!host || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const waiting = Array.from(host.querySelectorAll<HTMLElement>("[data-reveal]")).filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight,
    );
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.removeAttribute("data-wait");
          seen.unobserve(entry.target);
        }),
      { rootMargin: "0px 0px -40px 0px" },
    );
    waiting.forEach((el) => {
      el.setAttribute("data-wait", "");
      seen.observe(el);
    });
    return () => {
      seen.disconnect();
      waiting.forEach((el) => el.removeAttribute("data-wait"));
    };
  }, [root]);
}

function Logo({ name }: { name: string }) {
  const logo = brandLogo(name);
  if (!logo) return null;
  return (
    <svg className="lp-logo" viewBox={`0 0 ${logo.vb} ${logo.vb}`} aria-hidden="true" focusable="false">
      <path d={logo.d} fill={logo.color} fillRule={logo.eo ? "evenodd" : undefined} />
    </svg>
  );
}

/** Where the pane's button or your typing will take you. */
function Path({ href }: { href: string }) {
  return (
    <p className="lp-path" title={href}>
      Opens <code>{href}</code>
    </p>
  );
}

/* ------------------------------------------------------------------ the window: one pane per tool */

function HuntPane() {
  const [picks, setPicks] = useState(["javascript"]);
  const [level, setLevel] = useState<Level>("easy");
  const [sort, setSort] = useState(SORTS[0].value);
  const [warning, setWarning] = useState("");
  const current = LEVELS.find((l) => l.value === level)!;
  const href = huntHref(picks, level, sort);

  const toggle = (value: string) => {
    const on = picks.includes(value);
    if (on && picks.length === 1) return setWarning("Keep at least one");
    if (!on && picks.length >= MAX_PICKS) return setWarning(`Hunt takes up to ${MAX_PICKS}`);
    setWarning("");
    setPicks(on ? picks.filter((v) => v !== value) : [...picks, value]);
  };

  return (
    <>
      <div className="lp-cols">
        <div>
          <p className="lp-label" id="lp-stack">
            Your stack
            <span className={warning ? "lp-warn" : undefined} aria-live="polite">
              {warning || `${picks.length} of ${MAX_PICKS}`}
            </span>
          </p>
          <div className="lp-chips" role="group" aria-labelledby="lp-stack">
            {STACKS.map(([name, value]) => (
              <button
                type="button"
                key={value}
                className="lp-chip"
                style={{ "--c": brandLogo(name)?.color } as React.CSSProperties}
                aria-pressed={picks.includes(value)}
                onClick={() => toggle(value)}
              >
                <Logo name={name} />
                {name}
              </button>
            ))}
          </div>

          <p className="lp-label lp-gap" id="lp-level">
            Difficulty
          </p>
          <div className="lp-seg lp-levels" role="group" aria-labelledby="lp-level">
            {LEVELS.map((l) => (
              <button type="button" key={l.value} style={tone(l.tone)} aria-pressed={level === l.value} onClick={() => setLevel(l.value)}>
                <i />
                {l.label}
              </button>
            ))}
          </div>
          <p className="lp-hint">
            Looks for labels such as <code>{current.tags[0]}</code> and <code>{current.tags[1]}</code>.
          </p>
        </div>

        <div>
          <p className="lp-label" id="lp-sort">
            Show first
          </p>
          <div className="lp-rows" role="group" aria-labelledby="lp-sort">
            {SORTS.map((s) => (
              <button type="button" key={s.value} aria-pressed={sort === s.value} onClick={() => setSort(s.value)}>
                <b>{s.label}</b>
                <span>{s.hint}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="lp-foot">
        <Link href={href} className="lp-btn lp-btn-tool">
          Show open issues
        </Link>
        <span className="lp-note">Searching needs a free account.</span>
        <Path href={href} />
      </div>
    </>
  );
}

function LensePane() {
  const [link, setLink] = useState("");
  const [bad, setBad] = useState(false);
  const [reader, setReader] = useState(READERS[0].id);
  const target = toGithubUrl(link);
  const current = READERS.find((r) => r.id === reader)!;

  return (
    <>
      <div className="lp-cols">
        <div>
          <label htmlFor="lp-repo" className="lp-label">
            Repository, issue or pull request
          </label>
          <Form
            action="/gitlense"
            className="lp-field"
            onSubmit={(e: React.SyntheticEvent) => {
              if (target) return;
              e.preventDefault();
              setBad(true);
            }}
          >
            <input
              id="lp-repo"
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="github.com/owner/repo"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setBad(false);
              }}
              aria-invalid={bad || undefined}
              aria-describedby="lp-repo-help"
            />
            <input type="hidden" name="url" value={target} />
            <button type="submit" className="lp-btn lp-btn-tool">
              Open in GitLense
            </button>
          </Form>
          <p id="lp-repo-help" className={bad ? "lp-hint lp-bad" : "lp-hint"} role={bad ? "alert" : undefined}>
            {bad ? "That is not a GitHub link. Paste one like github.com/owner/repo." : "Public repositories only."}
          </p>
          <div className="lp-examples" role="group" aria-label="Repositories to try">
            {REPOS.map((repo) => (
              <button
                type="button"
                key={repo}
                aria-pressed={link === repo}
                onClick={() => {
                  setLink(repo);
                  setBad(false);
                }}
              >
                {repo}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="lp-label" id="lp-reader">
            Written for
          </p>
          <div className="lp-seg" role="group" aria-labelledby="lp-reader">
            {READERS.map((r) => (
              <button type="button" key={r.id} aria-pressed={reader === r.id} onClick={() => setReader(r.id)}>
                {r.name}
              </button>
            ))}
          </div>
          <p className="lp-reader">
            <strong>{current.who}</strong> {current.text}
          </p>
        </div>
      </div>

      <div className="lp-foot">
        <Path href={target ? `/gitlense?url=${target}` : "/gitlense"} />
      </div>
    </>
  );
}

function FindPane() {
  const [text, setText] = useState(EXAMPLES[0]);
  const parts = useMemo(() => planParts(parsePrompt(text)), [text]);
  const query = text.trim();

  return (
    <>
      <div className="lp-cols">
        <div>
          <label htmlFor="lp-find" className="lp-label">
            Describe the project you want
          </label>
          <Form action="/discovery" className="lp-field">
            <input id="lp-find" name="p" type="text" required maxLength={MAX_PROMPT} enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="lp-btn lp-btn-tool">
              Search
            </button>
          </Form>
          <div className="lp-examples" role="group" aria-label="Example searches">
            {EXAMPLES.map((example) => (
              <button type="button" key={example} aria-pressed={text === example} onClick={() => setText(example)}>
                {example}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="lp-label">What Discovery understood</p>
          <ul className="lp-tags" aria-live="polite">
            {parts.map((part) => (
              <li key={part.id}>
                {part.key && <span>{part.key}</span>}
                {part.label}
              </li>
            ))}
          </ul>
          <p className="lp-hint">Every filter is shown and can be removed. Compare up to three repos.</p>
        </div>
      </div>

      <div className="lp-foot">
        <Path href={query ? `/discovery?p=${query}` : "/discovery"} />
      </div>
    </>
  );
}

function TrendPane() {
  const [fresh, setFresh] = useState(true);
  const [days, setDays] = useState(7);
  const [sort, setSort] = useState("stars");
  const query = [fresh ? `list=new&window=${days}` : "", sort === "stars" ? "" : `sort=${sort}`].filter(Boolean).join("&");
  const href = query ? `/trending?${query}` : "/trending";
  const { order } = TREND_SORTS.find((s) => s.value === sort)!;

  return (
    <>
      <div className="lp-cols">
        <div>
          <p className="lp-label" id="lp-list">
            List
          </p>
          <div className="lp-seg" role="group" aria-labelledby="lp-list">
            <button type="button" aria-pressed={!fresh} onClick={() => setFresh(false)}>
              Popular
            </button>
            <button type="button" aria-pressed={fresh} onClick={() => setFresh(true)}>
              New
            </button>
          </div>
          <p className="lp-label lp-gap" id="lp-days">
            Created in the last
          </p>
          <div className="lp-seg" role="group" aria-labelledby="lp-days">
            {[7, 30, 90].map((d) => (
              <button type="button" key={d} disabled={!fresh} aria-pressed={fresh && days === d} onClick={() => setDays(d)}>
                {d} days
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="lp-label" id="lp-by">
            Sort by
          </p>
          <div className="lp-chips" role="group" aria-labelledby="lp-by">
            {TREND_SORTS.map((s) => (
              <button type="button" key={s.value} className="lp-chip" aria-pressed={sort === s.value} onClick={() => setSort(s.value)}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="lp-hint">
            {fresh ? `Repos created in the last ${days} days` : "Repos of any age"}, {order}. Open one for stars over time and
            merged pull requests.
          </p>
        </div>
      </div>

      <div className="lp-foot">
        <Link href={href} className="lp-btn lp-btn-tool">
          Open this list
        </Link>
        <Path href={href} />
      </div>
    </>
  );
}

const PANES: Record<ToolId, () => React.JSX.Element> = { hunt: HuntPane, gitlense: LensePane, discovery: FindPane, trending: TrendPane };

/** Tabs over four panes. From 760px they share one grid cell so the window never changes height; phones show only the open one. */
function Showcase() {
  const [index, setIndex] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = TOOLS.length - 1;
    const to: Record<string, number> = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last };
    const next = to[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setIndex(next);
    tabs.current[next]?.focus();
  };

  return (
    <div className="lp-win">
      <div className="lp-bar">
        <div className="lp-tabs" role="tablist" aria-label="Try a tool" onKeyDown={onKeyDown} style={{ "--i": index } as React.CSSProperties}>
          <span className="lp-mark" aria-hidden="true" />
          {TOOLS.map((t, i) => (
            <button
              type="button"
              role="tab"
              key={t.id}
              id={`lp-tab-${t.id}`}
              aria-controls={`lp-pane-${t.id}`}
              aria-selected={i === index}
              tabIndex={i === index ? 0 : -1}
              style={tone(t.tone)}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              onClick={() => setIndex(i)}
            >
              <i />
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div className="lp-panes">
        {TOOLS.map((t, i) => {
          const Pane = PANES[t.id];
          return (
            <div
              key={t.id}
              className="lp-pane"
              role="tabpanel"
              id={`lp-pane-${t.id}`}
              aria-labelledby={`lp-tab-${t.id}`}
              data-on={i === index || undefined}
              style={tone(t.tone)}
            >
              <p className="lp-pane-name">{t.name}</p>
              <Pane />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ hero */

function Hero() {
  return (
    <section className="lp-hero">
      <div className="lp-wrap">
        <h1 className="lp-h1">
          <span>
            <s className="lp-old">Stop reading tutorials.</s>{" "}
          </span>
          <span>Start fixing real issues.</span>
        </h1>
        <p className="lp-sub">OSHunt finds open issues for your stack and explains each repo in plain English.</p>
        <div className="lp-actions">
          <Link href="/hunt" className="lp-btn lp-btn-primary">
            Start hunting for free
          </Link>
          <Link href="/howitworks" className="lp-btn">
            See how it works
          </Link>
        </div>
        <p className="lp-fine">Free while in public beta. GitHub sign-in asks for your profile and email, never write access.</p>
        <Showcase />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ stacks strip */

function Marquee() {
  const track = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  // Changing the rate keeps the strip where it is. Changing the CSS duration would make it jump.
  const pace = (rate: number) => track.current?.getAnimations().forEach((a) => a.updatePlaybackRate(rate));

  return (
    <section className="lp-stacks" aria-labelledby="lp-stacks-title">
      <div className="lp-wrap lp-stacks-head">
        <h2 id="lp-stacks-title">Hunt issues in the stacks you already use</h2>
        <button type="button" className="lp-pause" aria-label={paused ? "Play the logo strip" : "Pause the logo strip"} onClick={() => setPaused((p) => !p)}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        </button>
      </div>
      <div className="lp-window" onPointerEnter={() => pace(0.2)} onPointerLeave={() => pace(1)}>
        <div className="lp-track" ref={track} data-paused={paused || undefined}>
          {[false, true].map((copy) => (
            <ul key={String(copy)} aria-hidden={copy || undefined}>
              {MARQUEE.map((name) => (
                <li key={name}>
                  <Logo name={name} />
                  {name}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ steps: from issue to pull request */

const VISUALS = [
  <dl className="lp-levelmap" key="find">
    {LEVELS.map((l) => (
      <div key={l.value} style={tone(l.tone)}>
        <dt>
          <i />
          {l.label}
        </dt>
        <dd>
          <code>{l.tags[0]}</code>
          <code>{l.tags[1]}</code>
        </dd>
      </div>
    ))}
  </dl>,
  <dl className="lp-checks" key="check">
    {CHECKS.map(([term, meaning]) => (
      <div key={term}>
        <dt>{term}</dt>
        <dd>{meaning}</dd>
      </div>
    ))}
  </dl>,
  <ol className="lp-road" key="read" aria-label="Roadmap from fork to merged pull request">
    {ROADMAP.map(([phase, what]) => (
      <li key={phase}>
        <b>{phase}</b>
        <span>{what}</span>
      </li>
    ))}
  </ol>,
  <blockquote className="lp-draft" key="ask">
    <p className="lp-example">Example</p>
    <p>Hi, I would like to work on this.</p>
    <p>
      The build fails because the search bar calls <code>useSearchParams()</code> with no Suspense boundary. I plan to wrap
      it in <code>&lt;Suspense&gt;</code> and check the static build.
    </p>
    <p>Is this still open?</p>
  </blockquote>,
  <div key="ship">
    <p className="lp-example">Example</p>
    <p className="lp-pr">fix: wrap the search bar in Suspense</p>
    <ol className="lp-flow">
      <li>
        <b>Opened</b>
        <span>From your fork, linked to the issue</span>
      </li>
      <li>
        <b>Reviewed</b>
        <span>A maintainer asks for a change</span>
      </li>
      <li>
        <b>Merged</b>
        <span>Your commit is in main</span>
      </li>
    </ol>
  </div>,
];

function Steps() {
  return (
    <section className="lp-sec" id="how-it-works" aria-labelledby="lp-steps-title">
      <div className="lp-wrap">
        <header className="lp-head" data-reveal>
          <h2 className="lp-h2" id="lp-steps-title">
            From issue to pull request.
          </h2>
          <p className="lp-lede">Finding an issue is the easy part. Here is everything between that and your pull request.</p>
        </header>
        <ol className="lp-bento">
          {STEPS.map((step, i) => (
            <li className="lp-card" key={step.title} style={tone(step.tone)} data-reveal>
              <div className="lp-shot">{VISUALS[i]}</div>
              <p className="lp-num">
                Step {i + 1} in {step.tool}
              </p>
              <h3>{step.title}</h3>
              <p className="lp-text">{step.text}</p>
              <Link href={step.href} className="lp-link">
                {step.link}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ see the difference */

function Difference() {
  return (
    <section className="lp-sec" id="difference" aria-labelledby="lp-diff-title">
      <div className="lp-wrap lp-diff">
        <div data-reveal>
          <h2 className="lp-h2" id="lp-diff-title">
            See the difference.
          </h2>
          <p className="lp-lede">Confused by the issue. Confident in the fix.</p>
          <p className="lp-hint">An illustration, not a real issue or result. Check any suggestion before you rely on it.</p>
        </div>

        <figure className="lp-file" data-reveal>
          <figcaption>
            acme/web-app <span>issue 42</span>
          </figcaption>
          <ol className="lp-code">
            <li data-k="hunk">The issue as you find it</li>
            <li data-k="del">
              <b aria-hidden="true">−</b>
              <span>
                Build fails: <code>useSearchParams() should be wrapped in a suspense boundary</code>
              </span>
            </li>
            <li data-k="del">
              <b aria-hidden="true">−</b>
              <span>6 replies, and nobody says which file to change</span>
            </li>
            <li data-k="hunk">AI breakdown: where to start</li>
            <li data-k="add">
              <b aria-hidden="true">+</b>
              <span>
                The search bar in the shared header reads <code>useSearchParams()</code>.
              </span>
            </li>
            <li data-k="add">
              <b aria-hidden="true">+</b>
              <span>
                Wrap <code>&lt;SearchBar /&gt;</code> in <code>&lt;Suspense&gt;</code> in <code>components/header.tsx</code>.
              </span>
            </li>
            <li data-k="hunk">GitLense context: why it broke</li>
            <li data-k="add">
              <b aria-hidden="true">+</b>
              <span>The query string is unknown at build time, so Next.js needs a fallback to prerender the page.</span>
            </li>
          </ol>
        </figure>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ account and limits */

function Account() {
  return (
    <section className="lp-sec" aria-labelledby="lp-free-title">
      <div className="lp-wrap">
        <header className="lp-head" data-reveal>
          <h2 className="lp-h2" id="lp-free-title">
            Free, with a daily limit you can see.
          </h2>
          <p className="lp-lede">AI calls cost money, so each account gets a set number that resets every 24 hours.</p>
        </header>

        <div className="lp-three">
          <div className="lp-box" data-reveal>
            <h3>A new account starts with</h3>
            {ALLOWANCE.map((a) => (
              <div className="lp-meter" key={a.name} style={tone(a.tone)}>
                <p>
                  {a.name}
                  <span>
                    {a.total} of {a.total} left
                  </span>
                </p>
                <div>
                  <i />
                </div>
              </div>
            ))}
            <div className="lp-links">
              <Link href="/signin" className="lp-btn">
                Create a free account
              </Link>
              <Link href="/dashboard" className="lp-link">
                Dashboard
              </Link>
              <Link href="/bookmarks" className="lp-link">
                Bookmarks
              </Link>
            </div>
          </div>

          <div className="lp-box" data-reveal>
            <h3>Uses the limit</h3>
            <ul>
              {COUNTS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="lp-box" data-reveal>
            <h3>Does not count</h3>
            <ul>
              {DOES_NOT_COUNT.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <h3 className="lp-gap">OSHunt never</h3>
            <ul className="lp-never">
              {NEVER.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ page */

export default function Home() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);

  return (
    <>
      <style>{css}</style>
      {/* Tabs need JavaScript. Without it every pane is shown, one under the other. */}
      <noscript>
        <style>{noScriptCss}</style>
      </noscript>
      <HomeNav />

      <main className="lp" id="main" ref={root}>
        <Hero />
        <Marquee />
        <Steps />
        <Difference />
        <Account />

        <section className="lp-sec lp-cta" aria-labelledby="lp-cta-title">
          <div className="lp-wrap" data-reveal>
            <h2 className="lp-h2" id="lp-cta-title">
              Your next contribution starts with one good hunt.
            </h2>
            <p className="lp-lede">The first real fix makes the rest of the repo feel a lot less intimidating.</p>
            <Link href="/hunt" className="lp-btn lp-btn-primary">
              Start hunting for free
            </Link>

            {/* Hunt links to /#support, so this id has to stay. */}
            <div className="lp-support" id="support">
              <div>
                <h3>Keep OSHunt free</h3>
                <p>{SUPPORT_LINK.desc}</p>
              </div>
              <Link href={SUPPORT_LINK.href} className="lp-btn">
                <Coffee aria-hidden="true" />
                {SUPPORT_LINK.label}
              </Link>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}

/* ------------------------------------------------------------------ styles */

const noScriptCss = `.lp-bar{display:none}.lp .lp-panes{display:block}.lp .lp-pane{display:flex;opacity:1;visibility:visible;border-top:1px solid var(--lp-line2)}.lp .lp-pane-name{display:block}`;

const css = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Outfit:wght@500;600&display=swap');

html:has(.lp),body:has(.lp){overflow-x:clip}

.lp{
  --lp-bg:var(--os-bg,#090909);--lp-s1:var(--os-s1,#0f0f10);--lp-s2:var(--os-s2,#151516);--lp-s3:var(--os-s3,#1d1d20);
  --lp-line:var(--os-line,#1d1d1f);--lp-line2:var(--os-line2,#2a2a2d);--lp-line3:var(--os-line3,#3a3a3f);
  --lp-fg:var(--os-fg,#ededed);--lp-body:var(--os-body,#c8c8cc);--lp-mut:var(--os-mut,#a1a1a8);--lp-white:#f6f6f7;
  --lp-lime:var(--os-ac,#a8ff3e);--lp-green:#39d353;--lp-sky:#79c0ff;--lp-amber:#e3b341;--lp-orange:#ff9d5c;--lp-rose:#ff7b9c;--lp-violet:#b794ff;--lp-red:#f85149;
  --c:var(--lp-lime);
  --lp-sans:'Inter',ui-sans-serif,system-ui,sans-serif;
  --lp-display:'Outfit','Inter',ui-sans-serif,system-ui,sans-serif;
  --lp-mono:'JetBrains Mono',ui-monospace,SFMono-Regular,monospace;
  --lp-ease:cubic-bezier(.23,1,.32,1);
  background:var(--lp-bg);color:var(--lp-body);font:400 14.5px/1.6 var(--lp-sans);overflow-x:clip;-webkit-font-smoothing:antialiased;
}
.lp *,.lp *::before,.lp *::after{box-sizing:border-box}
:where(.lp) h1,:where(.lp) h2,:where(.lp) h3{margin:0;min-width:0;font-family:var(--lp-display);font-weight:600;color:var(--lp-fg);text-wrap:balance;overflow-wrap:break-word}
:where(.lp) p,:where(.lp) ul,:where(.lp) ol,:where(.lp) dl,:where(.lp) dd,:where(.lp) figure,:where(.lp) blockquote{margin:0;padding:0}
:where(.lp) ul,:where(.lp) ol{list-style:none}
:where(.lp) p,:where(.lp) li,:where(.lp) dd{text-wrap:pretty}
:where(.lp) button{margin:0;padding:0;border:0;background:none;font:inherit;color:inherit;cursor:pointer}
:where(.lp) a{color:inherit;text-decoration:none}
:where(.lp) b,:where(.lp) strong{font-weight:500}
.lp code{font-family:var(--lp-mono)}
.lp :focus-visible{outline:2px solid var(--c);outline-offset:2px}

.lp-wrap{width:100%;max-width:1080px;margin-inline:auto;padding-left:max(20px,env(safe-area-inset-left));padding-right:max(20px,env(safe-area-inset-right))}
.lp-sec{padding-block:clamp(52px,6vw,80px);border-top:1px solid var(--lp-line);scroll-margin-top:var(--os-nav,64px)}
.lp-head{max-width:560px;margin:0 auto 32px;text-align:center}
.lp-h2{font-size:clamp(25px,2.7vw,34px);line-height:1.15;letter-spacing:-.022em}
.lp-lede{margin-top:10px;font-size:14.5px;color:var(--lp-mut);text-wrap:pretty}
.lp-hint{margin-top:10px;font-size:12.5px;line-height:1.6;color:var(--lp-mut)}
.lp-hint code{padding:1px 5px;border-radius:4px;background:var(--lp-s3);font-size:12px;color:var(--lp-body);white-space:nowrap}
.lp-gap{margin-top:18px}

/* buttons and links */
.lp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:7px 15px;border:1px solid var(--lp-line3);border-radius:6px;background:var(--lp-s1);font:500 13.5px/1.2 var(--lp-sans);color:var(--lp-fg);text-align:center;touch-action:manipulation;-webkit-user-select:none;user-select:none;transition:background-color .15s var(--lp-ease),border-color .15s var(--lp-ease),transform .1s var(--lp-ease)}
.lp-btn:active{transform:scale(.98)}
.lp-btn svg{width:15px;height:15px;color:var(--lp-amber)}
.lp-btn-primary{border-color:var(--lp-white);background:var(--lp-white);color:#0a0a0a}
.lp-btn-tool{border-color:var(--c);background:var(--c);color:#0a0a0a}
.lp-link{display:inline-flex;align-items:center;min-height:30px;font:500 13px var(--lp-sans);color:var(--c);text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--c) 35%,transparent);text-underline-offset:4px}

/* hero */
.lp-hero{padding:calc(var(--os-nav,64px) + clamp(24px,4.5vh,52px)) 0 8px;text-align:center}
.lp-h1{font-size:clamp(32px,min(4.3vw,8vh),54px);line-height:1.08;letter-spacing:-.032em}
.lp-h1>span{display:block}
.lp-old{color:var(--lp-mut);text-decoration:none;background:linear-gradient(var(--lp-red),var(--lp-red)) no-repeat 0 56%/100% .055em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.lp-sub{max-width:44ch;margin:16px auto 0;font-size:clamp(15px,1.25vw,16.5px);color:var(--lp-body);text-wrap:balance}
.lp-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:22px}
.lp-fine{max-width:96ch;margin:12px auto 0;font-size:12px;color:var(--lp-mut);text-wrap:balance}

/* the window */
.lp-win{margin-top:clamp(28px,5vh,48px);border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1);text-align:left}
.lp-bar{display:flex;justify-content:center;padding:6px;border-bottom:1px solid var(--lp-line2)}
.lp-tabs{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));width:min(440px,100%)}
.lp-mark{position:absolute;top:0;bottom:0;left:0;width:25%;border-radius:4px;background:var(--lp-s3);transform:translateX(calc(var(--i) * 100%));transition:transform .2s var(--lp-ease)}
.lp-tabs button{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;min-width:0;min-height:32px;border-radius:4px;font:500 13px var(--lp-sans);color:var(--lp-mut);transition:color .15s var(--lp-ease)}
.lp-tabs button i{flex:none;width:6px;height:6px;border-radius:2px;background:var(--c)}
.lp-tabs button[aria-selected=true]{color:var(--lp-fg)}
.lp-panes{display:grid;grid-template-columns:minmax(0,1fr)}
.lp-pane{display:flex;flex-direction:column;grid-area:1/1;min-width:0;padding:18px;opacity:0;visibility:hidden;transition:opacity .2s var(--lp-ease),visibility 0s .2s}
.lp-pane[data-on]{opacity:1;visibility:visible;transition:opacity .2s var(--lp-ease)}
.lp-pane-name{display:none;margin-bottom:14px;font:600 15px var(--lp-display);color:var(--c)}
.lp-cols{display:grid;flex:1;align-content:start;grid-template-columns:minmax(0,1fr);gap:22px}
.lp-cols>div{min-width:0}
.lp-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:18px;padding-top:14px;border-top:1px solid var(--lp-line)}
.lp-note{font-size:12.5px;color:var(--lp-mut)}
.lp-path{display:flex;gap:6px;min-width:0;max-width:100%;margin-left:auto;font:400 12px var(--lp-mono);color:var(--lp-mut);white-space:nowrap}
.lp-path code{min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--lp-body)}

/* controls */
.lp-label{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:9px;font:500 12.5px var(--lp-sans);color:var(--lp-fg)}
.lp-label span{font-weight:400;color:var(--lp-mut)}
.lp-label span.lp-warn{color:var(--lp-amber)}
.lp-logo{flex:none;width:14px;height:14px}
.lp-chips{display:flex;flex-wrap:wrap;gap:6px}
.lp-chip{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:0 10px;border:1px solid var(--lp-line2);border-radius:4px;font:500 12.5px var(--lp-sans);color:var(--lp-body);transition:border-color .12s var(--lp-ease),background-color .12s var(--lp-ease),transform .1s var(--lp-ease)}
.lp-chip:active{transform:scale(.97)}
.lp-chip[aria-pressed=true]{border-color:color-mix(in srgb,var(--c) 60%,transparent);background:color-mix(in srgb,var(--c) 14%,transparent);color:var(--lp-fg)}
.lp-seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px;padding:3px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-bg)}
.lp-seg button{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0;min-height:28px;padding:2px 4px;border-radius:4px;font:500 12.5px var(--lp-sans);color:var(--lp-mut)}
.lp-seg button[aria-pressed=true]{background:var(--lp-s3);color:var(--lp-fg)}
.lp-seg button:disabled{opacity:.4;cursor:default}
.lp-levels i,.lp-levelmap i{flex:none;width:6px;height:6px;border-radius:2px;background:var(--c)}
.lp-levels button[aria-pressed=true]{background:color-mix(in srgb,var(--c) 16%,transparent)}
.lp-rows{display:grid;gap:2px}
.lp-rows button{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0 12px;width:100%;padding:8px 10px;border:1px solid transparent;border-radius:4px;text-align:left}
.lp-rows b{font-weight:500;font-size:13px;color:var(--lp-body)}
.lp-rows span{font-size:12px;color:var(--lp-mut)}
.lp-rows button[aria-pressed=true]{border-color:var(--lp-line3);background:var(--lp-s2)}
.lp-rows button[aria-pressed=true] b{color:var(--lp-fg)}
.lp-field{display:flex;flex-wrap:wrap;gap:8px}
.lp-field input[type=text]{flex:1 1 180px;min-width:0;height:36px;padding:0 11px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-bg);color:var(--lp-fg);font:400 16px var(--lp-mono)}
.lp-field input[aria-invalid]{border-color:var(--lp-red)}
.lp-hint.lp-bad{color:var(--lp-red)}
.lp-reader{margin-top:12px;font-size:13px;color:var(--lp-mut)}
.lp-reader strong{font-weight:500;color:var(--lp-fg)}
.lp-examples{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.lp-examples button{min-height:28px;padding:3px 9px;border:1px solid var(--lp-line2);border-radius:4px;font-size:12px;text-align:left;color:var(--lp-mut)}
.lp-examples button[aria-pressed=true]{border-color:var(--lp-line3);color:var(--lp-fg)}
.lp-tags{display:flex;flex-wrap:wrap;gap:6px}
.lp-tags li{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;min-height:28px;padding:2px 9px;border-radius:4px;background:var(--lp-s3);font-weight:500;font-size:12.5px;color:var(--lp-fg);overflow-wrap:anywhere}
.lp-tags span{font-weight:400;color:var(--lp-mut)}

/* stacks strip */
.lp-stacks{padding-block:36px 40px}
.lp-stacks-head{display:flex;justify-content:center;align-items:center;gap:10px;margin-bottom:14px;text-align:center}
.lp-stacks h2{font:400 12.5px var(--lp-sans);color:var(--lp-mut)}
.lp-pause{display:inline-flex;flex:none;align-items:center;justify-content:center;width:26px;height:26px;border:1px solid var(--lp-line2);border-radius:4px;color:var(--lp-mut)}
.lp-pause svg{width:11px;height:11px}
.lp-window{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}
.lp-track{display:flex;width:max-content;animation:lp-slide 34s linear infinite}
.lp-track[data-paused]{animation-play-state:paused}
.lp-track ul{display:flex}
.lp-track li{display:flex;align-items:center;gap:8px;height:28px;margin-right:34px;font-weight:500;font-size:13px;color:var(--lp-body);white-space:nowrap}
@keyframes lp-slide{to{transform:translateX(-50%)}}

/* steps grid */
.lp-bento{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.lp-card{position:relative;display:flex;flex-direction:column;min-width:0;padding:8px 8px 10px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1);transition:border-color .15s var(--lp-ease)}
.lp-shot{display:flex;flex-direction:column;justify-content:center;margin-bottom:14px;padding:12px 14px;border-radius:4px;background:var(--lp-bg)}
.lp-num,.lp-card h3,.lp-text,.lp-card>.lp-link{padding-inline:8px}
.lp-num{font-weight:500;font-size:12px;color:var(--c)}
.lp-card h3{margin-block:3px 5px;font-size:17px;line-height:1.25;letter-spacing:-.01em}
.lp-text{font-size:13px;line-height:1.55;color:var(--lp-mut)}
.lp-card>.lp-link{align-self:flex-start;margin-top:auto;padding-top:8px}
.lp-card>.lp-link::after{content:"";position:absolute;inset:0;border-radius:6px}
.lp-levelmap>div{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;padding:8px 0}
.lp-levelmap>div+div{border-top:1px solid var(--lp-line)}
.lp-levelmap dt{display:flex;align-items:center;gap:7px;font-weight:500;font-size:13px;color:var(--lp-fg)}
.lp-levelmap dd{display:flex;flex-wrap:wrap;gap:6px}
.lp-levelmap code{padding:1px 6px;border-radius:4px;background:var(--lp-s3);font-size:12px;color:var(--lp-body)}
.lp-checks>div{display:grid;grid-template-columns:88px minmax(0,1fr);gap:10px;padding:5px 0;align-items:baseline}
.lp-checks>div+div{border-top:1px solid var(--lp-line)}
.lp-checks dt{font-weight:500;font-size:12.5px;color:var(--c)}
.lp-checks dd{font-size:12.5px;line-height:1.5;color:var(--lp-mut)}
.lp-road li{display:grid;grid-template-columns:44px minmax(0,1fr);gap:10px;padding:8px 0;align-items:baseline}
.lp-road li+li{border-top:1px solid var(--lp-line)}
.lp-road b{font:500 12px var(--lp-mono);color:var(--c)}
.lp-road span{font-size:12.5px;line-height:1.5;color:var(--lp-body)}
.lp-example{margin-bottom:6px;font-size:12px;color:var(--lp-mut)}
.lp-draft{font:400 12px/1.6 var(--lp-mono);color:var(--lp-body)}
.lp-draft p+p{margin-top:6px}
.lp-draft .lp-example{margin-top:0;font-family:var(--lp-sans)}
.lp-pr{margin-bottom:12px;font:500 12px/1.5 var(--lp-mono);color:var(--lp-fg)}
.lp-flow li{position:relative;display:grid;padding:0 0 9px 20px}
.lp-flow li:last-child{padding-bottom:0}
.lp-flow li::before{content:"";position:absolute;left:0;top:5px;width:8px;height:8px;border-radius:2px;background:var(--c)}
.lp-flow li:not(:last-child)::after{content:"";position:absolute;left:3px;top:16px;bottom:-2px;width:2px;background:var(--lp-line3)}
.lp-flow b{font-weight:500;font-size:12.5px;line-height:1.45;color:var(--lp-fg)}
.lp-flow span{font-size:12px;line-height:1.45;color:var(--lp-mut)}

/* see the difference */
.lp-diff{display:grid;grid-template-columns:minmax(0,1fr);gap:28px;align-items:center}
.lp-file{min-width:0;overflow:hidden;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1)}
.lp-file figcaption{display:flex;justify-content:space-between;gap:12px;padding:9px 14px;border-bottom:1px solid var(--lp-line2);background:var(--lp-s2);font:500 12px var(--lp-mono);color:var(--lp-fg)}
.lp-file figcaption span{color:var(--lp-mut)}
.lp-code{font:400 12px/1.7 var(--lp-mono)}
.lp-code li{display:grid;grid-template-columns:14px minmax(0,1fr);gap:6px;padding:4px 14px;overflow-wrap:anywhere}
.lp-code li[data-k=hunk]{display:block;padding-block:7px;background:var(--lp-s2);color:var(--lp-mut)}
.lp-code li[data-k=del]{background:color-mix(in srgb,var(--lp-red) 9%,transparent);color:var(--lp-body)}
.lp-code li[data-k=del] b{color:var(--lp-red)}
.lp-code li[data-k=add]{background:color-mix(in srgb,var(--lp-lime) 7%,transparent);color:var(--lp-fg)}
.lp-code li[data-k=add] b{color:var(--lp-lime)}

/* limits */
.lp-three{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.lp-box{display:flex;flex-direction:column;min-width:0;padding:16px 18px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1)}
.lp-box h3{margin-bottom:10px;font-size:14.5px}
.lp-box h3.lp-gap{margin-top:16px;padding-top:14px;border-top:1px solid var(--lp-line)}
.lp-box li{padding-block:3px;font-size:13px;line-height:1.5;color:var(--lp-mut)}
.lp-never li{position:relative;padding-left:16px}
.lp-never li::before{content:"×";position:absolute;left:1px;color:var(--lp-red)}
.lp-meter{margin-bottom:12px}
.lp-meter p{display:flex;justify-content:space-between;gap:12px;font-size:13px}
.lp-meter p span{font:400 12px var(--lp-mono);color:var(--c)}
.lp-meter>div{height:4px;margin-top:6px;border-radius:2px;background:var(--lp-s3)}
.lp-meter i{display:block;height:100%;border-radius:2px;background:var(--c)}
.lp-links{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;margin-top:auto;padding-top:8px}
.lp-links .lp-btn{flex:1 0 100%}

/* closing */
.lp-cta{text-align:center}
.lp-cta .lp-h2{max-width:24ch;margin-inline:auto}
.lp-cta .lp-btn-primary{margin-top:22px}
.lp-support{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;max-width:620px;margin:44px auto 0;padding:14px 16px;border:1px solid var(--lp-line2);border-radius:6px;text-align:left;scroll-margin-top:96px}
.lp-support h3{font-size:14.5px}
.lp-support p{font-size:13px;color:var(--lp-mut)}

[data-reveal]{transition:opacity .4s var(--lp-ease),transform .4s var(--lp-ease)}
[data-wait]{opacity:0;transform:translateY(10px)}

@media (hover:hover) and (pointer:fine){
  .lp-btn:hover{border-color:var(--lp-mut)}
  .lp-btn-primary:hover{border-color:#fff;background:#fff}
  .lp-btn-tool:hover{border-color:var(--c);background:color-mix(in srgb,var(--c) 86%,#fff)}
  .lp-link:hover{text-decoration-color:var(--c)}
  .lp-tabs button:hover,.lp-examples button:hover,.lp-pause:hover{color:var(--lp-fg)}
  .lp-chip:hover,.lp-examples button:hover{border-color:var(--lp-line3)}
  .lp-rows button:hover{background:var(--lp-s2)}
  .lp-seg button:hover:not(:disabled){color:var(--lp-fg)}
  .lp-card:hover{border-color:var(--lp-line3)}
  .lp-field input[type=text]{font-size:13px}
}
@media (pointer:coarse){
  .lp-btn,.lp-chip,.lp-seg button,.lp-rows button,.lp-tabs button,.lp-examples button,.lp-link{min-height:44px}
  .lp-field input[type=text]{height:44px}
  .lp-pause{width:36px;height:36px}
}
@media (min-width:640px){
  .lp-pane{padding:22px 24px}
}
@media (max-width:759px){
  .lp-panes{display:block}
  .lp-pane:not([data-on]){display:none}
}
@media (min-width:760px){
  .lp-cols{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:32px}
  .lp-bento{grid-template-columns:repeat(6,minmax(0,1fr))}
  .lp-card{display:grid;grid-column:span 2;grid-row:span 5;grid-template-rows:subgrid;row-gap:0}
  .lp-card:nth-child(-n+2){grid-column:span 3}
  .lp-shot{min-height:176px}
  .lp-card>.lp-link{align-self:end}
}
@media (min-width:860px){
  .lp-diff{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:48px}
  .lp-three{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media (max-width:479px){
  .lp-actions .lp-btn,.lp-foot .lp-btn,.lp-field .lp-btn,.lp-support .lp-btn,.lp-cta .lp-btn{width:100%}
  .lp-tabs button{gap:4px;font-size:12px}
  .lp-path{margin-left:0}
}
@media (prefers-reduced-motion:no-preference){
  .lp-old{animation:lp-strike .5s .35s var(--lp-ease) backwards}
}
@keyframes lp-strike{from{background-size:0 .055em}}
@media (prefers-reduced-motion:reduce){
  .lp *,.lp *::before,.lp *::after{transition:none!important}
  .lp-track{width:auto;animation:none}
  .lp-track ul{flex-wrap:wrap;justify-content:center;width:100%;padding-inline:20px}
  .lp-track ul[aria-hidden]{display:none}
  .lp-track li{margin-inline:12px}
  .lp-window{-webkit-mask-image:none;mask-image:none}
  .lp-pause{display:none}
}
`;