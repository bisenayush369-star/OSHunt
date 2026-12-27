"use client";

// The landing page. Everything it needs is in this file, and its styles are scoped under .lp so the navbar and the
// footer keep their own look. The previews are real controls: what you pick goes into a link that opens that tool
// already set up.

import Form from "next/form";
import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Bookmark, Braces, Check, Coffee, Coins, Gauge, PenLine, ShieldCheck } from "lucide-react";
import HomeNav from "@/components/ui/HomeNav";
import { SITE_URL, SUPPORT_LINK } from "@/components/site/config";
import { brandLogo } from "@/components/lib/brand-logos";
import { MAX_PROMPT, parsePrompt, planParts } from "@/components/lib/discovery/prompt";

const HOST = SITE_URL.replace(/^https?:\/\//, "");

/* ------------------------------------------------------------------ colour */

// One colour per meaning, used the same way everywhere on the page. White is kept for the things that matter most.
const LIME = "#a8ff3e"; // OSHunt and Hunt
const GREEN = "#39d353"; // GitLense
const SKY = "#79c0ff"; // Discovery
const AMBER = "#e3b341"; // Trending, money
const VIOLET = "#b794ff"; // merged pull requests, drafts
const ORANGE = "#ff9d5c";
const ROSE = "#ff7b9c";

/** Sets --c, the colour an element and its children paint with. */
const tint = (color?: string) => ({ "--c": color }) as React.CSSProperties;

/* ------------------------------------------------------------------ content */

type Level = "easy" | "medium" | "hard" | "extreme";

// Name, and the value /hunt reads from ?stack=
const STACKS: [string, string][] = [
  ["JavaScript", "javascript"], ["TypeScript", "typescript"], ["Python", "python"], ["Go", "go"], ["Rust", "rust"],
  ["Java", "java"], ["React", "react"], ["Next.js", "nextjs"], ["Vue", "vue"], ["Django", "django"],
];
const MAX_PICKS = 6; // the same limit Hunt has

const LEVELS: { value: Level; label: string; color: string; tags: [string, string] }[] = [
  { value: "easy", label: "Easy", color: GREEN, tags: ["good first issue", "beginner"] },
  { value: "medium", label: "Medium", color: AMBER, tags: ["intermediate", "medium"] },
  { value: "hard", label: "Hard", color: ORANGE, tags: ["hard", "advanced"] },
  { value: "extreme", label: "Extreme", color: ROSE, tags: ["expert", "extreme"] },
];

const MARQUEE = [
  "React", "Next.js", "TypeScript", "JavaScript", "Node.js", "Python", "Django", "FastAPI", "Vue", "Svelte", "Angular",
  "Express", "Prisma", "MongoDB", "PostgreSQL", "Go", "Rust", "Java", "Kotlin", "Swift", "PHP", "Ruby", "C#", "C++",
  "Docker", "Tailwind CSS",
];

// Each number is counted in the code: the Hunt technology list, the GitLense roadmap and the GitLense parsers.
const FACTS = [
  { value: "146", label: "technologies to filter by", color: LIME },
  { value: "9", label: "steps from fork to merged PR", color: GREEN },
  { value: "11", label: "languages GitLense parses", color: GREEN },
  { value: "₹0", label: "no paid plans", color: "#ededed" },
];

// Where each step happens, and that place's colour
const PLACE = { Hunt: LIME, GitLense: GREEN, GitHub: VIOLET } as const;

const STEPS: { title: string; where: keyof typeof PLACE; text: string }[] = [
  { title: "Pick your stack and level", where: "Hunt", text: "Add up to six technologies and say how hard you want it. Difficulty comes from each issue's own GitHub labels." },
  { title: "Check nobody is on it", where: "Hunt", text: "Sort by merge odds or unassigned first. Open an issue to see who is on it and whether someone already asked." },
  { title: "Read the repo before the code", where: "GitLense", text: "Paste the repo or issue link for an overview and a roadmap written for your level." },
  { title: "Ask before you start", where: "Hunt", text: "The Draft proposal button writes a short comment. You edit it and post it on GitHub yourself." },
  { title: "Open a small pull request", where: "GitHub", text: "Fork the repo, make the change and open the pull request. OSHunt never sends it for you." },
];

const SORTS = [
  { value: "best-odds", label: "Best merge odds", hint: "Outside PRs merged most often" },
  { value: "fastest-merge", label: "Fastest merge", hint: "Outside PRs merged soonest" },
  { value: "unassigned", label: "Unassigned first", hint: "Nobody is working on it yet" },
  { value: "bounty", label: "Biggest bounty", hint: "Largest stated amount first" },
];

const READERS = [
  { id: "explorer", name: "Explorer", who: "New to this stack", text: "Plain English, every term explained, every command spelled out." },
  { id: "architect", name: "Architect", who: "Comfortable with code", text: "How the repo is organized and what to know before changing it." },
  { id: "veteran", name: "Veteran", who: "Done this before", text: "Trade-offs, risks and the parts a quick skim would miss." },
];

const ROADMAP: [string, string[]][] = [
  ["Setup", ["Fork and clone", "Install and configure", "Run it once"]],
  ["Find", ["Pick an issue", "Find the code"]],
  ["Build", ["Make the change", "Test and lint"]],
  ["Ship", ["Open the pull request", "Review and merge"]],
];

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

const FEATURES = [
  { icon: Gauge, color: LIME, title: "Merge odds from real history", text: "Before you claim an issue, see how often that repo recently merged pull requests from outside contributors." },
  { icon: Coins, color: LIME, title: "Bounties, read from the issue", text: "If an issue states a bounty, Hunt shows the amount. OSHunt does not hold or check the money, so confirm it is still open." },
  { icon: PenLine, color: LIME, title: "You post, not us", text: "The Draft proposal button writes the comment. Nothing reaches GitHub until you paste it there yourself." },
  { icon: Braces, color: GREEN, title: "Reads the code, not only the README", text: "GitLense parses code in 11 languages, so its briefing can point at real files and folders." },
  { icon: Bookmark, color: "#ededed", title: "Bookmarks that keep the details", text: "Save a repo or an issue and come back to the details you saw when you saved it." },
  { icon: ShieldCheck, color: "#ededed", title: "A sign-in that cannot touch your code", text: "GitHub sign-in asks for your basic profile and email. No private repositories and no write access." },
];

// Free-tier limits, as set in components/lib/quota.ts
const ALLOWANCE = [
  { name: "GitHub reads", total: 15, color: SKY },
  { name: "AI answers", total: 5, color: VIOLET },
];

const COUNTS = [
  "A search in Hunt or Discovery",
  "A search you type in Trending",
  "Opening a repo in Discovery or Trending",
  "A GitLense briefing, file explanation or chat answer",
  "A Draft proposal in Hunt",
];
const DOES_NOT_COUNT = ["Popular and New lists in Trending", "Your bookmarks", "Your dashboard"];

/* ------------------------------------------------------------------ helpers */

/** Accepts "owner/repo" or any GitHub link to a repo, issue or pull request, and returns the form /gitlense reads. */
function toGithubUrl(raw: string) {
  const found = raw.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([a-z0-9-]+\/[\w.-]+)(\/(?:issues|pull)\/\d+)?(?:[/?#].*)?$/i);
  return found ? `https://github.com/${found[1]}${found[2] ?? ""}` : "";
}

// Sections fade up the first time they are scrolled to. They are hidden only after the page has loaded and only if they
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

/** The address a preview will open. */
function Address({ path, color = "var(--lp-ac)" }: { path: string; color?: string }) {
  return (
    <div className="lp-bar" title={HOST + path}>
      <i style={{ background: color }} />
      <span>
        <em>{HOST}</em>
        {path}
      </span>
    </div>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="lp-kicker">
      <i />
      {children}
    </p>
  );
}

/* ------------------------------------------------------------------ sections */

type StarterProps = {
  picks: string[];
  setPicks: (next: string[]) => void;
  level: Level;
  setLevel: (next: Level) => void;
};

function Hero({ picks, setPicks, level, setLevel }: StarterProps) {
  const [warning, setWarning] = useState("");
  const current = LEVELS.find((l) => l.value === level)!;
  const href = `/hunt?stack=${picks.join(",")}&level=${level}`;

  const toggle = (value: string) => {
    const on = picks.includes(value);
    if (on && picks.length === 1) return setWarning("Keep at least one");
    if (!on && picks.length >= MAX_PICKS) return setWarning(`Hunt takes up to ${MAX_PICKS}`);
    setWarning("");
    setPicks(on ? picks.filter((v) => v !== value) : [...picks, value]);
  };

  return (
    <section className="lp-hero" id="/whatisoshunt">
      <div className="lp-wrap">
        <p className="lp-status">
          <i />
          Now in public beta
        </p>
        <h1 className="lp-h1">
          Stop reading tutorials. <em>Start fixing real issues.</em>
        </h1>
        <p className="lp-sub">
          OSHunt finds open issues for your stack, explains the project in plain English, and helps you get from issue to
          pull request.
        </p>

        <div className="lp-win lp-starter">
          <Address path={href} />
          <div className="lp-pane">
            <p className="lp-label" id="lp-stack">
              Your stack
              <span className={warning ? "lp-warn" : undefined} aria-live="polite">
                {warning || `${picks.length} of ${MAX_PICKS}`}
              </span>
            </p>
            <div className="lp-chips" role="group" aria-labelledby="lp-stack">
              {STACKS.map(([name, value]) => (
                <button type="button" key={value} className="lp-chip" style={tint(brandLogo(name)?.color)} aria-pressed={picks.includes(value)} onClick={() => toggle(value)}>
                  <Logo name={name} />
                  {name}
                </button>
              ))}
            </div>

            <p className="lp-label lp-next" id="lp-level">
              Difficulty
            </p>
            <div className="lp-seg lp-levels" role="group" aria-labelledby="lp-level">
              {LEVELS.map((l) => (
                <button type="button" key={l.value} style={tint(l.color)} aria-pressed={level === l.value} onClick={() => setLevel(l.value)}>
                  <i />
                  {l.label}
                </button>
              ))}
            </div>
            <p className="lp-hint">
              Looks for labels such as <code>{current.tags[0]}</code> and <code>{current.tags[1]}</code>.
            </p>

            <div className="lp-go">
              <Link href={href} className="lp-btn lp-btn-primary">
                Show open issues
                <ArrowRight aria-hidden="true" />
              </Link>
              <p>Searching needs a free account. OSHunt never changes your GitHub.</p>
            </div>
          </div>
        </div>

        <Link href="/howitworks" className="lp-textlink">
          See how it works
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function Marquee() {
  const track = useRef<HTMLDivElement>(null);
  // Changing the rate keeps the strip where it is. Changing the CSS duration would make it jump.
  const pace = (rate: number) => track.current?.getAnimations().forEach((a) => a.updatePlaybackRate(rate));

  return (
    <section className="lp-marquee" aria-labelledby="lp-marquee-title">
      <h2 id="lp-marquee-title">Hunt issues in the stacks you already use</h2>
      <div className="lp-window" onPointerEnter={() => pace(0.2)} onPointerLeave={() => pace(1)}>
        <div className="lp-track" ref={track}>
          {[false, true].map((copy) => (
            <ul key={String(copy)} aria-hidden={copy || undefined}>
              {MARQUEE.map((name) => (
                <li key={name} style={tint(brandLogo(name)?.color)}>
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

function HowItWorks() {
  return (
    <section className="lp-sec" id="how-it-works">
      <div className="lp-wrap lp-how">
        <div className="lp-how-intro">
          <Kicker>How it works</Kicker>
          <h2 className="lp-h2">Your first pull request, step by step.</h2>
          <p className="lp-lede">Five steps from choosing a stack to an open pull request.</p>
          <Link href="/howitworks" className="lp-textlink">
            Read the full guide
            <ArrowRight aria-hidden="true" />
          </Link>
          <div className="lp-never">
            <p>What OSHunt never does</p>
            <ul>
              <li>Comment, open issues or send pull requests for you</li>
              <li>Ask for your private repositories</li>
              <li>Change anything on your GitHub account</li>
            </ul>
          </div>
        </div>
        <ol className="lp-rail">
          {STEPS.map((step) => (
            <li key={step.title} style={tint(PLACE[step.where])} data-reveal>
              <div>
                <h3>{step.title}</h3>
                <span>{step.where}</span>
              </div>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

type ToolProps = {
  id: "hunt" | "gitlense" | "discovery" | "trending";
  name: string;
  color: string;
  title: React.ReactNode;
  text: string;
  points: string[];
  flip?: boolean;
  children: React.ReactNode;
};

function Tool({ id, name, color, title, text, points, flip, children }: ToolProps) {
  return (
    <section id={id} className={flip ? "lp-sec lp-flip" : "lp-sec"} style={{ "--tool": color } as React.CSSProperties}>
      <div className="lp-wrap lp-tool">
        <div className="lp-copy" data-reveal>
          <Kicker>{name}</Kicker>
          <h2 className="lp-h2">{title}</h2>
          <p className="lp-lede">{text}</p>
          <ul className="lp-points">
            {points.map((point) => (
              <li key={point}>
                <Check aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
          <Link href={`/${id}`} className="lp-textlink">
            Open {name}
            <ArrowRight aria-hidden="true" />
          </Link>
        </div>
        <div data-reveal>{children}</div>
      </div>
    </section>
  );
}

function HuntPreview({ picks, level }: { picks: string[]; level: Level }) {
  const [sort, setSort] = useState(SORTS[0].value);
  const href = `/hunt?stack=${picks.join(",")}&level=${level}&sort=${sort}`;
  const names = picks.map((value) => STACKS.find((s) => s[1] === value)?.[0]).join(", ");

  return (
    <div className="lp-win">
      <Address path={href} />
      <div className="lp-rows" role="group" aria-label="Sort issues by">
        {SORTS.map((s) => (
          <button type="button" key={s.value} aria-pressed={sort === s.value} onClick={() => setSort(s.value)}>
            <b>{s.label}</b>
            <span>{s.hint}</span>
          </button>
        ))}
      </div>
      <div className="lp-foot">
        <p>
          From your picks above: {names} · {LEVELS.find((l) => l.value === level)?.label ?? level}
        </p>
        <Link href={href} className="lp-btn">
          Open Hunt with this sort
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function LensePreview() {
  const [link, setLink] = useState("");
  const [bad, setBad] = useState(false);
  const [reader, setReader] = useState(READERS[0].id);
  const target = toGithubUrl(link);
  const current = READERS.find((r) => r.id === reader)!;

  return (
    <div className="lp-win">
      <Address path={target ? `/gitlense?url=${target}` : "/gitlense"} color="var(--tool)" />
      <div className="lp-pane">
        <Form
          action="/gitlense"
          className="lp-field"
          onSubmit={(e: React.SyntheticEvent) => {
            if (target) return;
            e.preventDefault();
            setBad(true);
          }}
        >
          <label htmlFor="lp-repo" className="lp-sr">
            GitHub repository, issue or pull request link
          </label>
          <input
            id="lp-repo"
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://github.com/owner/repo"
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setBad(false);
            }}
            aria-invalid={bad || undefined}
            aria-describedby="lp-repo-help"
          />
          <input type="hidden" name="url" value={target} />
          <button type="submit" className="lp-btn">
            Open in GitLense
          </button>
        </Form>
        <p id="lp-repo-help" className={bad ? "lp-hint lp-bad" : "lp-hint"} role={bad ? "alert" : undefined}>
          {bad ? "That is not a GitHub link. Paste one like github.com/owner/repo." : "A public repository, issue or pull request"}
        </p>

        <div className="lp-seg lp-next" role="group" aria-label="Reading level">
          {READERS.map((r) => (
            <button type="button" key={r.id} aria-pressed={reader === r.id} onClick={() => setReader(r.id)}>
              {r.name}
            </button>
          ))}
        </div>
        <p className="lp-hint">
          <strong>{current.who}.</strong> {current.text}
        </p>

        <ol className="lp-road">
          {ROADMAP.map(([phase, steps]) => (
            <li key={phase}>
              <b>{phase}</b>
              <ul>
                {steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function QueryPreview() {
  const [text, setText] = useState(EXAMPLES[0]);
  const parts = useMemo(() => planParts(parsePrompt(text)), [text]);
  const query = text.trim();

  return (
    <div className="lp-win">
      <Address path={query ? `/discovery?p=${query}` : "/discovery"} color="var(--tool)" />
      <div className="lp-pane">
        <Form action="/discovery" className="lp-field">
          <label htmlFor="lp-find" className="lp-sr">
            Describe the project you want
          </label>
          <input id="lp-find" name="p" type="text" required maxLength={MAX_PROMPT} enterKeyHint="search" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="lp-btn">
            Run this search
          </button>
        </Form>
        <div className="lp-examples" role="group" aria-label="Example searches">
          {EXAMPLES.map((example) => (
            <button type="button" key={example} aria-pressed={text === example} onClick={() => setText(example)}>
              {example}
            </button>
          ))}
        </div>
        <p className="lp-label lp-next">What Discovery understood</p>
        <ul className="lp-tags" aria-live="polite">
          {parts.map((part) => (
            <li key={part.id}>
              {part.key && <span>{part.key}</span>}
              {part.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function TrendPreview() {
  const [fresh, setFresh] = useState(true);
  const [days, setDays] = useState(7);
  const [sort, setSort] = useState("stars");
  const query = [fresh ? `list=new&window=${days}` : "", sort === "stars" ? "" : `sort=${sort}`].filter(Boolean).join("&");
  const href = query ? `/trending?${query}` : "/trending";
  const { order } = TREND_SORTS.find((s) => s.value === sort)!;

  return (
    <div className="lp-win">
      <Address path={href} color="var(--tool)" />
      <div className="lp-pane">
        <div className="lp-seg" role="group" aria-label="List">
          <button type="button" aria-pressed={!fresh} onClick={() => setFresh(false)}>
            Popular
          </button>
          <button type="button" aria-pressed={fresh} onClick={() => setFresh(true)}>
            New
          </button>
        </div>
        <p className="lp-label lp-next" id="lp-days">
          Created in the last
        </p>
        <div className="lp-seg" role="group" aria-labelledby="lp-days">
          {[7, 30, 90].map((d) => (
            <button type="button" key={d} disabled={!fresh} aria-pressed={fresh && days === d} onClick={() => setDays(d)}>
              {d} days
            </button>
          ))}
        </div>
        <p className="lp-label lp-next" id="lp-by">
          Sort by
        </p>
        <div className="lp-chips" role="group" aria-labelledby="lp-by">
          {TREND_SORTS.map((s) => (
            <button type="button" key={s.value} className="lp-chip" aria-pressed={sort === s.value} onClick={() => setSort(s.value)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="lp-foot">
        <p>
          {fresh ? `Repos created in the last ${days} days` : "Repos of any age"}, {order}
        </p>
        <Link href={href} className="lp-btn">
          Open this list
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function Difference() {
  const winbar = (title: string) => (
    <div className="lp-winbar">
      <i style={{ background: "#ff5f56" }} />
      <i style={{ background: "#ffbd2e" }} />
      <i style={{ background: "#27c93f" }} />
      <span>{title}</span>
    </div>
  );

  return (
    <section className="lp-sec lp-diff" id="difference">
      <div className="lp-wrap">
        <h2 className="lp-diff-title">See the difference</h2>
        <p className="lp-diff-sub">One confusing issue in. Two kinds of clarity out. Illustrative example, not a real issue or analysis.</p>

        <div className="lp-diff-body" data-reveal>
          <p className="lp-eyebrow lp-red">
            <i />
            Before
          </p>
          <div className="lp-card">
            {winbar("github.com/vercel/next.js")}
            <div className="lp-cardbody">
              <strong>Issue #59231: Hydration mismatch on useSearchParams</strong>
              <small>2 days old · 6 replies · still unresolved</small>
            </div>
          </div>

          <div className="lp-arrows">
            <ArrowDown size={16} aria-hidden="true" />
            <ArrowDown size={16} aria-hidden="true" />
          </div>

          <div className="lp-split">
            <div>
              <p className="lp-eyebrow">
                <i />
                AI reads the bug
              </p>
              <div className="lp-card">
                {winbar("oshunt — ai breakdown")}
                <div className="lp-cardbody">
                  Root cause found in <code>/app/layout.tsx</code> — the fix is a 2-line Suspense wrap.
                </div>
              </div>
              <p className="lp-caption">Points to the files most likely involved, so you know where to start. Check it before you rely on it.</p>
            </div>
            <div>
              <p className="lp-eyebrow">
                <i />
                GitLense context
              </p>
              <div className="lp-card">
                {winbar("oshunt — gitlense")}
                <div className="lp-cardbody">Root layouts are Server Components — a client hook there blocks SSR for the whole route tree.</div>
              </div>
              <p className="lp-caption">Explains why it broke, in plain English, so you understand the repo instead of just patching it.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Allowance() {
  return (
    <section className="lp-sec" aria-labelledby="lp-free-title">
      <div className="lp-wrap">
        <div className="lp-head" data-reveal>
          <Kicker>Your space</Kicker>
          <h2 className="lp-h2" id="lp-free-title">
            Free, with a daily allowance you can see.
          </h2>
          <p className="lp-lede">OSHunt is free. The AI calls are not, so each account has a limit that resets 24 hours after you first use it.</p>
        </div>
        <div className="lp-free" data-reveal>
          <div className="lp-win">
            <Address path="/dashboard" />
            <div className="lp-pane">
              <p className="lp-label">A new account starts with</p>
              {ALLOWANCE.map(({ name, total, color }) => (
                <div className="lp-meter" key={name} style={tint(color)}>
                  <p>
                    {name}
                    <span>
                      {total} of {total} left
                    </span>
                  </p>
                  <div>
                    <i />
                  </div>
                </div>
              ))}
              <div className="lp-links">
                <Link href="/signin" className="lp-btn lp-btn-primary">
                  Create a free account
                </Link>
                <Link href="/dashboard" className="lp-textlink">
                  Dashboard
                </Link>
                <Link href="/bookmarks" className="lp-textlink">
                  Bookmarks
                </Link>
              </div>
            </div>
          </div>
          <div className="lp-costs">
            <div style={tint(AMBER)}>
              <h3>Uses the allowance</h3>
              <ul>
                {COUNTS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div style={tint(GREEN)}>
              <h3>Does not count</h3>
              <ul>
                {DOES_NOT_COUNT.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ page */

export default function Home() {
  const [picks, setPicks] = useState(["javascript"]);
  const [level, setLevel] = useState<Level>("easy");
  const root = useRef<HTMLElement>(null);
  useReveal(root);

  return (
    <>
      <style>{css}</style>
      <HomeNav />

      <main className="lp" ref={root}>
        <Hero picks={picks} setPicks={setPicks} level={level} setLevel={setLevel} />
        <Marquee />

        <section className="lp-facts" aria-label="OSHunt in numbers">
          <ul className="lp-wrap">
            {FACTS.map((fact) => (
              <li key={fact.label} style={tint(fact.color)}>
                <b>{fact.value}</b>
                <span>{fact.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <HowItWorks />

        <section className="lp-slogan">
          <p data-reveal>
            The first real fix makes the rest of the repo feel <em>a lot less intimidating.</em>
          </p>
        </section>
        <section className="lp-banner">
          <p>
            Confused by the issue. <strong>Confident in the fix.</strong>
          </p>
        </section>

        <Tool
          id="hunt"
          name="Hunt"
          color={LIME}
          title={
            <>
              Find issues you can <em>actually get merged.</em>
            </>
          }
          text="Filter open issues by stack and difficulty, see whether a repo merges outside contributors, and pick one nobody is working on."
          points={[
            "Merge odds from the repo's recent outside pull requests",
            "Bounties shown when the issue states one",
            "Sort by merge odds, merge speed, unassigned first or bounty",
          ]}
        >
          <HuntPreview picks={picks} level={level} />
        </Tool>

        <Tool
          id="gitlense"
          name="GitLense"
          color={GREEN}
          title={
            <>
              Read the repo <em>before you touch it.</em>
            </>
          }
          text="Paste a repository, issue or pull request link. You get an overview, a roadmap from fork to merged pull request, and a chat that already knows the repo."
          points={[
            "Parses C, C++, C#, Go, Java, JavaScript, PHP, Python, Ruby, Rust and TypeScript",
            "Three reading levels, from first time to veteran",
            "Public repositories only, so your private code stays private",
          ]}
          flip
        >
          <LensePreview />
        </Tool>

        <Tool
          id="discovery"
          name="Discovery"
          color={SKY}
          title={
            <>
              Describe what you want. <em>Get matching repos.</em>
            </>
          }
          text="Write it the way you would say it. Discovery turns your sentence into filters you can see and remove, then returns repositories that match."
          points={[
            "Every filter it understood is shown, and each one can be removed",
            "Compare up to three repos side by side",
            "What each repo is, what it is for and how to run it",
          ]}
        >
          <QueryPreview />
        </Tool>

        <Tool
          id="trending"
          name="Trending"
          color={AMBER}
          title={
            <>
              See what developers <em>are starring.</em>
            </>
          }
          text="Popular lists the most starred repositories of all time. New shows the best ones created in the last 7, 30 or 90 days."
          points={[
            "Sort by stars, growth, forks, open issues or last update",
            "Stars over time, commits and merged pull requests for any repo",
            "Save the ones you want to come back to",
          ]}
          flip
        >
          <TrendPreview />
        </Tool>

        <section className="lp-sec" aria-labelledby="lp-feat-title">
          <div className="lp-wrap">
            <div className="lp-head" data-reveal>
              <Kicker>Built different</Kicker>
              <h2 className="lp-h2" id="lp-feat-title">
                Not just a list. A guide.
              </h2>
              <p className="lp-lede">Finding an issue is the easy part. OSHunt also helps with everything between that and your pull request.</p>
            </div>
            <ul className="lp-cards">
              {FEATURES.map(({ icon: FeatureIcon, color, title, text }) => (
                <li key={title} style={tint(color)} data-reveal>
                  <span>
                    <FeatureIcon aria-hidden="true" strokeWidth={1.75} />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Difference />
        <Allowance />

        <section className="lp-sec lp-cta">
          <div className="lp-wrap">
            <div className="lp-cta-box" data-reveal>
              <h2 className="lp-h2">
                Your next contribution starts with <em>one good hunt.</em>
              </h2>
              <p className="lp-lede">
                Stop browsing issues in isolation. Start finding the right bug for your stack, understanding the fix, and moving
                toward your next contribution.
              </p>
              <Link href="/hunt" className="lp-btn lp-btn-primary">
                Start hunting for free
                <ArrowRight aria-hidden="true" />
              </Link>
              <p className="lp-fine">Works with any public repository · nothing to install · you&apos;re always in control</p>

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
          </div>
        </section>
      </main>
    </>
  );
}

/* ------------------------------------------------------------------ styles */

const css = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

.lp{
  --lp-bg:var(--os-bg,#090909);--lp-s1:var(--os-s1,#0f0f10);--lp-s2:var(--os-s2,#151516);--lp-s3:var(--os-s3,#1d1d20);
  --lp-line:var(--os-line,#1d1d1f);--lp-line2:var(--os-line2,#2a2a2d);--lp-line3:var(--os-line3,#3d3d42);
  --lp-fg:var(--os-fg,#ededed);--lp-body:var(--os-body,#c8c8cc);--lp-mut:var(--os-mut,#a1a1a8);
  --lp-ac:var(--os-ac,#a8ff3e);--lp-white:#f6f6f7;--lp-black:#0a0a0b;
  --lp-mono:var(--os-mono,'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace);
  --lp-sans:'Inter',ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;
  --lp-ease:var(--os-ease,cubic-bezier(.23,1,.32,1));
  background:var(--lp-bg);color:var(--lp-body);font:400 16px/1.65 var(--lp-sans);overflow-x:clip;-webkit-font-smoothing:antialiased;
}
:where(.lp) p,:where(.lp) ul,:where(.lp) ol{margin:0;padding:0;list-style:none}
:where(.lp) h1,:where(.lp) h2,:where(.lp) h3{margin:0;font-family:var(--lp-mono);font-weight:700;letter-spacing:-.03em;line-height:1.14;color:var(--lp-fg);text-wrap:balance}
:where(.lp) a{color:inherit;text-decoration:none}
:where(.lp) button{margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation}
.lp :focus-visible{outline:2px solid var(--lp-ac);outline-offset:2px}
.lp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

.lp-wrap{width:100%;max-width:1120px;margin-inline:auto;padding-inline:20px}
.lp-sec{padding-block:clamp(48px,6vw,80px);border-top:1px solid var(--lp-line);scroll-margin-top:64px}
.lp-head{max-width:660px;margin:0 auto 32px;text-align:center}
.lp-kicker{display:flex;align-items:center;gap:8px;margin-bottom:16px;font:500 12px/1 var(--lp-mono);color:var(--lp-mut)}
.lp-kicker i{width:7px;height:7px;border-radius:1px;background:currentColor}
.lp-head .lp-kicker{justify-content:center}
.lp-h2{font-size:clamp(27px,3.5vw,40px);letter-spacing:-.02em}
.lp-h2 em{font-style:normal;color:var(--tool,var(--lp-ac))}
.lp-lede{max-width:54ch;margin-top:16px;color:var(--lp-mut)}
.lp-head .lp-lede{margin-inline:auto}

.lp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:10px 16px;border:1px solid var(--lp-line3);border-radius:6px;font:600 13.5px/1.25 var(--lp-mono);color:var(--lp-fg);text-align:center;touch-action:manipulation;transition:border-color .15s var(--lp-ease),background-color .15s var(--lp-ease),transform .1s var(--lp-ease)}
.lp-btn:active{transform:scale(.98)}
.lp-btn svg{width:16px;height:16px;flex:none}
.lp-btn-primary{border-color:var(--lp-white);background:var(--lp-white);color:var(--lp-black)}
.lp-textlink{display:inline-flex;align-items:center;gap:6px;min-height:44px;font:600 13.5px var(--lp-mono);color:var(--lp-fg)}
.lp-textlink svg{width:16px;height:16px;transition:transform .15s var(--lp-ease)}

.lp-win{min-width:0;overflow:hidden;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1);text-align:left}
.lp-bar{display:flex;align-items:center;gap:10px;min-height:38px;padding:0 14px;border-bottom:1px solid var(--lp-line2);background:var(--lp-s2);font:500 12px var(--lp-mono);color:var(--lp-fg)}
.lp-bar i{flex:none;width:7px;height:7px;border-radius:1px}
.lp-bar span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lp-bar em{font-style:normal;color:var(--lp-mut)}
.lp-pane{padding:16px}
.lp-foot{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:16px;border-top:1px solid var(--lp-line)}
.lp-foot p{flex:1 1 200px;font-size:13px;color:var(--lp-mut)}

.lp-label{display:flex;justify-content:space-between;gap:12px;margin-bottom:12px;font:600 12px var(--lp-mono);color:var(--lp-fg)}
.lp-label span{font-weight:500;color:var(--lp-mut)}
.lp-label span.lp-warn{color:#e3b341}
.lp-next{margin-top:20px}
.lp-chips{display:flex;flex-wrap:wrap;gap:8px}
.lp-chip{display:inline-flex;align-items:center;gap:8px;min-height:36px;padding:0 12px;border:1px solid var(--lp-line2);border-radius:4px;font:500 12.5px var(--lp-mono);color:var(--lp-body);user-select:none;transition:border-color .12s var(--lp-ease),background-color .12s var(--lp-ease)}
.lp-chip[aria-pressed=true]{border-color:var(--c,var(--tool,#a8ff3e));background:color-mix(in srgb,var(--c,var(--tool,#a8ff3e)) 14%,transparent);color:#fff}
.lp-logo{flex:none;width:14px;height:14px}
.lp-seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);overflow:hidden;border:1px solid var(--lp-line2);border-radius:6px}
.lp-seg button{min-height:40px;padding:6px 4px;border-left:1px solid var(--lp-line2);font:500 12.5px var(--lp-mono);color:var(--lp-mut)}
.lp-seg button:first-child{border-left:0}
.lp-seg button[aria-pressed=true]{background:var(--lp-white);font-weight:600;color:var(--lp-black)}
.lp-levels button{display:flex;align-items:center;justify-content:center;gap:7px}
.lp-levels i{flex:none;width:7px;height:7px;border-radius:1px;background:var(--c)}
.lp-seg button:disabled{opacity:.4;cursor:default}
.lp-seg button:focus-visible,.lp-rows button:focus-visible{outline-offset:-3px}
.lp-hint{margin-top:12px;font-size:13px;color:var(--lp-mut)}
.lp-hint code{padding:1px 4px;border:1px solid var(--lp-line2);border-radius:4px;font:500 12px var(--lp-mono);color:var(--lp-body);white-space:nowrap}
.lp-hint strong{font-weight:600;color:var(--lp-fg)}
.lp-bad{color:#f85149}

.lp-hero{position:relative;padding-block:calc(var(--os-nav,64px) + clamp(28px,4vw,48px)) clamp(32px,4vw,48px);text-align:center}
.lp-status{display:inline-flex;align-items:center;gap:8px;font:500 12px var(--lp-mono);color:var(--lp-mut)}
.lp-status i{width:6px;height:6px;border-radius:1px;background:var(--lp-ac)}
.lp-h1{margin-top:20px;font-size:clamp(32px,5.6vw,60px);color:#fff}
.lp-h1 em{display:block;font-style:normal;color:var(--lp-ac)}
.lp-sub{max-width:58ch;margin:16px auto 0;font-size:clamp(15px,1.5vw,17.5px);color:var(--lp-mut)}
.lp-starter{position:relative;max-width:780px;margin:28px auto 8px}
.lp-starter::before{content:"";position:absolute;inset:0 0 auto;height:2px;background:var(--lp-ac)}
.lp-go{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;margin-top:20px;padding-top:16px;border-top:1px solid var(--lp-line)}
.lp-go p{flex:1 1 240px;font-size:13px;color:var(--lp-mut)}

.lp-marquee{padding-block:32px;border-top:1px solid var(--lp-line)}
.lp-marquee h2{margin-bottom:24px;padding-inline:20px;font-size:12px;font-weight:500;letter-spacing:0;text-align:center;color:var(--lp-mut)}
.lp-window{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent);mask-image:linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent)}
.lp-track{display:flex;width:max-content;animation:lp-slide 34s linear infinite}
.lp-track ul{display:flex}
.lp-track li{display:flex;align-items:center;gap:10px;height:44px;margin-right:10px;padding:0 16px;border:1px solid var(--lp-line);border-radius:6px;font:500 13.5px var(--lp-mono);color:var(--lp-body);white-space:nowrap}
.lp-track .lp-logo{width:18px;height:18px}
@keyframes lp-slide{to{transform:translateX(-50%)}}

.lp-facts{padding-block:32px;border-top:1px solid var(--lp-line)}
.lp-facts ul{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 8px}
.lp-facts li{text-align:center}
.lp-facts b{display:block;font:700 clamp(25px,6.5vw,42px)/1.2 var(--lp-mono);letter-spacing:-.03em;color:var(--c)}
.lp-facts span{display:block;font-size:12px;line-height:1.35;color:var(--lp-mut)}

.lp-how{display:grid;gap:48px}
.lp-how-intro .lp-textlink{margin-top:8px}
.lp-never{margin-top:16px;padding-top:16px;border-top:1px solid var(--lp-line)}
.lp-never p{margin-bottom:12px;font:600 12px var(--lp-mono);color:var(--lp-fg)}
.lp-never li{position:relative;padding-left:16px;font-size:14px;color:var(--lp-mut)}
.lp-never li+li{margin-top:6px}
.lp-never li::before{content:"×";position:absolute;left:0;color:#f85149}
.lp-rail li{position:relative;padding:0 0 32px 32px}
.lp-rail li:last-child{padding-bottom:0}
.lp-rail li::before{content:"";position:absolute;left:3px;top:4px;width:11px;height:11px;border:2px solid var(--c);border-radius:2px;background:var(--lp-bg)}
.lp-rail li::after{content:"";position:absolute;left:7.5px;top:20px;bottom:0;width:2px;background:var(--lp-line2)}
.lp-rail li:last-child::before{background:var(--c);transform:rotate(45deg)}
.lp-rail li:last-child::after{display:none}
.lp-rail li>div{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;margin-bottom:6px}
.lp-rail h3{font-size:16.5px}
.lp-rail span{padding:2px 8px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);border-radius:4px;background:color-mix(in srgb,var(--c) 9%,transparent);font:500 11px var(--lp-mono);color:var(--c)}
.lp-rail p{max-width:52ch;font-size:14.5px;color:var(--lp-mut)}

.lp-slogan{padding:clamp(40px,4.5vw,56px) 20px;border-top:1px solid var(--lp-line);text-align:center}
.lp-slogan p{max-width:36ch;margin-inline:auto;font:500 clamp(19px,2.4vw,26px)/1.5 var(--lp-mono);letter-spacing:-.02em;color:#fff;text-wrap:balance}
.lp-slogan em{font-style:normal;color:var(--lp-ac)}
.lp-banner{padding:clamp(24px,3.5vw,36px) 20px;background:var(--lp-white);text-align:center}
.lp-banner p{font:500 clamp(19px,2.8vw,28px)/1.5 var(--lp-mono);letter-spacing:-.02em;color:var(--lp-black);text-wrap:balance}
.lp-banner strong{font-weight:700;background:linear-gradient(transparent 64%,#a8ff3e 64%,#a8ff3e 94%,transparent 94%)}

.lp-tool{display:grid;gap:24px;align-items:center}
.lp-tool>*{min-width:0}
.lp-tool .lp-win{position:relative}
.lp-tool .lp-win::before{content:"";position:absolute;inset:0 0 auto;height:2px;background:var(--tool)}
.lp-copy .lp-kicker{color:var(--tool)}
.lp-points{display:grid;gap:8px;margin-top:16px}
.lp-points li{display:grid;grid-template-columns:16px minmax(0,1fr);gap:10px;font-size:14.5px}
.lp-points svg{width:16px;height:16px;margin-top:4px;color:var(--tool)}
.lp-copy .lp-textlink{margin-top:12px;color:var(--tool)}

.lp-rows button{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 16px;width:100%;padding:12px 16px;border-bottom:1px solid var(--lp-line);text-align:left}
.lp-rows button:last-child{border-bottom:0}
.lp-rows b{font:600 13.5px var(--lp-mono);color:var(--lp-body)}
.lp-rows span{font-size:12.5px;color:var(--lp-mut)}
.lp-rows button[aria-pressed=true]{background:var(--lp-s3)}
.lp-rows button[aria-pressed=true] b{color:var(--tool)}

.lp-field{display:flex;flex-wrap:wrap;gap:8px}
.lp-field input[type=text]{flex:1 1 220px;min-width:0;height:44px;padding:0 12px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-bg);color:var(--lp-fg);font:400 16px var(--lp-mono)}
.lp-field input:focus-visible{border-color:var(--tool,var(--lp-ac));outline:1px solid var(--tool,var(--lp-ac));outline-offset:0}
.lp-field input[aria-invalid=true]{border-color:#f85149}

.lp-examples{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.lp-examples button{padding:6px 10px;border:1px solid var(--lp-line);border-radius:4px;font:400 12px var(--lp-mono);color:var(--lp-mut);text-align:left}
.lp-examples button[aria-pressed=true]{border-color:var(--tool);color:var(--lp-fg)}
.lp-tags{display:flex;flex-wrap:wrap;gap:8px;min-height:32px}
.lp-tags li{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 10px;border:1px solid var(--lp-line3);border-radius:4px;font:500 12.5px var(--lp-mono);color:var(--lp-fg)}
.lp-tags span{color:var(--tool)}

.lp-road{display:grid;gap:1px;margin-top:16px;overflow:hidden;border:1px solid var(--lp-line);border-radius:6px;background:var(--lp-line)}
.lp-road>li{display:grid;grid-template-columns:48px minmax(0,1fr);align-items:baseline;gap:10px;padding:8px 12px;background:var(--lp-s1)}
.lp-road b{font:600 12px var(--lp-mono);color:var(--tool)}
.lp-road ul{display:flex;flex-wrap:wrap}
.lp-road ul li{font-size:12.5px;line-height:1.7}
.lp-road ul li:not(:last-child)::after{content:"·";margin:0 8px;color:var(--lp-mut)}

.lp-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.lp-cards li{display:grid;grid-template-columns:36px minmax(0,1fr);align-content:start;column-gap:16px;padding:16px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1)}
.lp-cards li>span{display:flex;grid-row:span 2;align-items:center;justify-content:center;width:36px;height:36px;border:1px solid color-mix(in srgb,var(--c) 38%,transparent);border-radius:6px;background:color-mix(in srgb,var(--c) 12%,transparent);color:var(--c)}
.lp-cards svg{width:18px;height:18px}
.lp-cards h3{margin-bottom:8px;font-size:15px}
.lp-cards p{font-size:13.5px;line-height:1.6;color:var(--lp-mut)}

.lp-diff{background-image:radial-gradient(rgba(255,255,255,.09) 1.2px,transparent 1.2px);background-size:22px 22px;background-position:center top}
.lp-diff-title{font-size:clamp(30px,5vw,48px);text-align:center;text-transform:uppercase}
.lp-diff-sub{max-width:440px;margin:14px auto 44px;font-size:14px;text-align:center;color:var(--lp-mut)}
.lp-diff-body{max-width:900px;margin-inline:auto}
.lp-eyebrow{display:flex;align-items:center;gap:7px;margin-bottom:12px;font:700 11px var(--lp-mono);letter-spacing:1.5px;text-transform:uppercase;color:var(--lp-ac)}
.lp-eyebrow i{width:6px;height:6px;border-radius:1px;background:currentColor;box-shadow:0 0 6px currentColor}
.lp-eyebrow.lp-red{color:#ff5f56}
.lp-card{overflow:hidden;border:1px solid var(--lp-line2);border-radius:6px;background:#0c0c0c}
.lp-winbar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid var(--lp-line2);background:var(--lp-s1);font:400 10.5px var(--lp-mono);color:var(--lp-mut)}
.lp-winbar i{flex:none;width:8px;height:8px;border-radius:50%}
.lp-winbar span{min-width:0;margin-left:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lp-cardbody{padding:24px 22px;font:400 13px/1.65 var(--lp-mono);color:var(--lp-fg)}
.lp-cardbody strong{display:block;font:600 15px/1.5 var(--lp-sans)}
.lp-cardbody small{font-size:12px;color:var(--lp-mut)}
.lp-cardbody code{font-family:var(--lp-mono);color:var(--lp-ac)}
.lp-caption{max-width:92%;margin-top:12px;font-size:13px;color:var(--lp-mut)}
.lp-arrows{display:flex;justify-content:space-around;margin:22px 0;padding:0 22%;color:var(--lp-ac)}
.lp-split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}

.lp-free{display:grid;gap:16px}
.lp-meter{margin-top:16px}
.lp-meter p{display:flex;justify-content:space-between;gap:12px;font:500 13px var(--lp-mono)}
.lp-meter span{color:var(--c)}
.lp-meter div{height:6px;margin-top:8px;border-radius:2px;background:var(--lp-s3)}
.lp-meter i{display:block;height:100%;border-radius:2px;background:var(--c)}
.lp-links{display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px;margin-top:24px}
.lp-costs{display:grid;gap:12px}
.lp-costs>div{padding:16px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1)}
.lp-costs h3{margin-bottom:8px;font-size:13px;color:var(--c)}
.lp-costs li{position:relative;padding:4px 0 4px 16px;font-size:13.5px;line-height:1.5;color:var(--lp-mut)}
.lp-costs li::before{content:"";position:absolute;left:0;top:11px;width:6px;height:6px;border-radius:1px;background:var(--c)}

.lp-cta{text-align:center}
.lp-cta-box{padding:clamp(32px,5vw,56px) 16px 16px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-s1)}
.lp-cta .lp-h2 em{display:block}
.lp-cta .lp-lede{margin:16px auto 24px}
.lp-fine{margin-top:16px;font-size:12.5px;color:var(--lp-mut)}
.lp-support{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;margin-top:36px;padding:16px;border:1px solid var(--lp-line2);border-radius:6px;background:var(--lp-bg);text-align:left;scroll-margin-top:88px}
.lp-support>div{flex:1 1 280px}
.lp-support h3{margin-bottom:2px;font-size:15px}
.lp-support p{font-size:14px;color:var(--lp-mut)}
.lp-support svg{color:#e3b341}

.lp [data-reveal]{transition:opacity .2s var(--lp-ease),transform .2s var(--lp-ease)}
.lp [data-wait]{opacity:0;transform:translateY(12px)}

@media (hover:hover) and (pointer:fine){
  .lp-btn:hover{border-color:var(--lp-mut)}
  .lp-btn-primary:hover{border-color:#fff;background:#fff}
  .lp-textlink:hover{text-decoration:underline;text-underline-offset:4px}
  .lp-textlink:hover svg{transform:translateX(3px)}
  .lp-chip[aria-pressed=false]:hover{border-color:var(--lp-line3)}
  .lp-seg button[aria-pressed=false]:not(:disabled):hover{color:var(--lp-fg)}
  .lp-rows button:hover{background:var(--lp-s2)}
  .lp-examples button:hover{color:var(--lp-fg)}
  .lp-track li:hover{border-color:var(--c);color:#fff}
  .lp-cards li:hover{border-color:color-mix(in srgb,var(--c) 55%,transparent)}
  .lp-field input[type=text]{font-size:14px}
}
@media (pointer:coarse){.lp-chip,.lp-examples button{min-height:40px}}
@media (min-width:640px){
  .lp-wrap{padding-inline:32px}
  .lp-pane{padding:24px}
  .lp-foot{padding:16px 24px}
}
@media (min-width:768px){
  .lp-facts span{font-size:13px}
  .lp-facts li+li{border-left:1px solid var(--lp-line)}
  .lp-cards{grid-template-columns:repeat(2,minmax(0,1fr))}
  .lp-cta-box{padding-inline:28px;padding-bottom:28px}
}
@media (min-width:900px){
  .lp-how{grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:80px;align-items:start}
  .lp-how-intro{position:sticky;top:96px}
  .lp-tool{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:64px}
  .lp-flip .lp-copy{order:2}
  .lp-free{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:stretch}
  .lp-costs{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (min-width:1024px){
  .lp-cards{grid-template-columns:repeat(3,minmax(0,1fr))}
  .lp-cards li{display:block;padding:20px}
  .lp-cards h3{margin:16px 0 8px}
}

@media (max-width:768px){
  .lp-split{grid-template-columns:minmax(0,1fr);gap:20px}
  .lp-arrows{justify-content:center;margin:20px 0;padding:0}
  .lp-arrows svg+svg{display:none}
  .lp-caption{max-width:100%}
}
@media (max-width:359px){
  .lp-facts ul{grid-template-columns:repeat(2,minmax(0,1fr))}
  .lp-levels{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
  .lp-levels button:nth-child(odd){border-left:0}
  .lp-levels button:nth-child(n+3){border-top:1px solid var(--lp-line2)}
}
@media (max-width:479px){
  .lp-bar em{display:none}
  .lp-go .lp-btn,.lp-foot .lp-btn,.lp-field .lp-btn,.lp-support .lp-btn{width:100%}
  .lp-sec{padding-block:32px}
  .lp-never,.lp-examples button:nth-child(3){display:none}
  .lp-cards li{grid-template-columns:32px minmax(0,1fr);column-gap:12px}
  .lp-cards li>span{grid-row:auto;width:32px;height:32px}
  .lp-cards svg{width:16px;height:16px}
  .lp-cards h3{align-self:center;margin:0}
  .lp-cards p{grid-column:1/-1;margin-top:8px}
}
@media (prefers-reduced-motion:reduce){
  .lp-window{-webkit-mask-image:none;mask-image:none}
  .lp-track{width:auto;justify-content:center;padding-inline:20px;animation:none}
  .lp-track ul{flex-wrap:wrap;justify-content:center;gap:10px;max-width:980px}
  .lp-track li{margin-right:0}
  .lp-track ul[aria-hidden]{display:none}
}
`;