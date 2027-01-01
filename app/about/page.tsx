import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, ArrowUpRight, PenLine, X } from "lucide-react"

import HomeNav from "@/components/ui/HomeNav"
import { CONTACT_EMAIL, NAV_LINKS } from "@/components/site/config"
import { GITHUB_URL, REPO_ISSUES, X_URL } from "@/lib/site-urls"

export const metadata: Metadata = {
  title: "About | OSHunt",
  description: "Why OSHunt exists, where each signal on an issue comes from, and where AI is and is not used.",
}

/* The parts of the example issue card. Each one has a line under the card that says where it comes from. */
const SOURCES = [
  {
    key: "level",
    sample: <Level />,
    text: "Read from the repository’s own GitHub labels, such as good first issue or beginner.",
  },
  {
    key: "odds",
    sample: <Odds />,
    text: "Worked out from the repository’s recent pull requests by outside contributors: how many were merged, and how long that took. With too little history, there is no rating.",
  },
  {
    key: "who",
    sample: <span>Unassigned</span>,
    text: "From GitHub. Read the thread before you claim it, because someone may already have asked.",
  },
  {
    key: "bounty",
    sample: <span className="ab-bounty">$ Bounty</span>,
    text: "Shown only when the issue says there is one. Check that it is still open before you work for it.",
  },
  {
    key: "draft",
    sample: <Draft />,
    text: "A comment asking to take the issue, written by AI from the issue’s text, with a plain template if that fails. It claims no experience for you. Edit it and post it yourself.",
  },
]

const WITH_AI = ["GitLense: the repo briefing, file explanations and chat answers", "Hunt: the Draft proposal button"]

const WITHOUT_AI = [
  "Issue search and filters",
  "Difficulty, merge odds and bounty",
  "Discovery: fixed rules read your sentence",
  "Trending: sorted from GitHub’s own numbers",
]

const NEVER = [
  "Comment, open issues or send pull requests for you.",
  "Ask for your private repositories, or for write access to your GitHub account.",
  "Show ads, build advertising profiles or sell your data.",
  "Rate a repository when there is too little history to go on.",
]

function Level() {
  return (
    <span className="ab-level">
      <i aria-hidden="true" />
      Easy
    </span>
  )
}

function Odds() {
  return (
    <span className="ab-odds">
      <span aria-hidden="true" className="ab-strip">
        <i />
        <i />
        <i className="ab-off" />
        <i />
        <i />
        <i />
        <i className="ab-off" />
        <i />
      </span>
      <b>High</b>
    </span>
  )
}

function Draft() {
  return (
    <span className="ab-draft">
      <PenLine aria-hidden="true" />
      Draft proposal
    </span>
  )
}

function IssueExample() {
  return (
    <figure className="ab-card">
      <figcaption>
        <span>example/notes-app</span>
        <span className="ab-tag">Example</span>
      </figcaption>
      <p className="ab-title">Search misses words that have accents</p>
      <p>
        <span className="ab-label">good first issue</span>
      </p>
      <dl className="ab-facts">
        <div data-f="level">
          <dt>Difficulty</dt>
          <dd>
            <Level />
          </dd>
        </div>
        <div data-f="odds">
          <dt>Merge odds</dt>
          <dd>
            <Odds />
          </dd>
        </div>
        <div data-f="who">
          <dt>Status</dt>
          <dd>Unassigned, no comments yet</dd>
        </div>
        <div data-f="bounty">
          <dt>Bounty</dt>
          <dd>
            <span className="ab-bounty">$ In the issue</span>
          </dd>
        </div>
      </dl>
      <div className="ab-card-foot">
        <span data-f="draft">
          <Draft />
        </span>
      </div>
    </figure>
  )
}

export default function AboutPage() {
  return (
    <>
      <style>{css}</style>
      <HomeNav />
      <main id="main" tabIndex={-1} className="ab">
        <div className="ab-wrap">
          <header className="ab-hero">
            <div>
              <h1>
                A <span className="ab-gfi">good first issue</span> label is not enough.
              </h1>
              <p>
                It does not say whether the maintainers still merge outside pull requests, whether someone has already asked for
                the issue, or how the code around it works. OSHunt helps you check all three before you give it an evening.
              </p>
              <div className="ab-actions">
                <Link href="/hunt" className="ab-btn ab-btn-primary">
                  Find an issue
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link href="/howitworks" className="ab-btn">
                  How it works
                </Link>
              </div>
            </div>
            <IssueExample />
          </header>

          <section className="ab-sec" aria-labelledby="ab-see">
            <div>
              <h2 id="ab-see">Where each part comes from</h2>
              <p className="ab-note">The card above is an example, not a real repository.</p>
            </div>
            <ul className="ab-src">
              {SOURCES.map((s) => (
                <li key={s.key} data-k={s.key}>
                  <span className="ab-sample">{s.sample}</span>
                  <span>{s.text}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="ab-sec" aria-labelledby="ab-tools">
            <div>
              <h2 id="ab-tools">The tools</h2>
              <p className="ab-note">Find a project or an issue, then read the code before you touch it.</p>
            </div>
            <ul className="ab-grid ab-tools">
              {NAV_LINKS.map((tool) => (
                <li key={tool.href}>
                  <Link href={tool.href}>
                    <b>
                      {tool.label}
                      <ArrowRight aria-hidden="true" />
                    </b>
                    <span>{tool.desc}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="ab-sec" aria-labelledby="ab-ai">
            <div>
              <h2 id="ab-ai">Where AI is used</h2>
              <p className="ab-note">In two places. The rest is ordinary code working on GitHub’s data.</p>
            </div>
            <div>
              <div className="ab-grid ab-ai">
                <div>
                  <h3>Uses AI</h3>
                  <ul>
                    {WITH_AI.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>No AI</h3>
                  <ul>
                    {WITHOUT_AI.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="ab-fine">
                AI answers can be wrong. When you use these two features, what you type and public repository content go to a
                model provider, so keep passwords and private code out. There is a daily limit, and your dashboard shows what
                is left. <Link href="/privacy#ai">How AI data is handled</Link>
              </p>
            </div>
          </section>

          <section className="ab-sec" aria-labelledby="ab-never">
            <div>
              <h2 id="ab-never">What OSHunt will not do</h2>
            </div>
            <ul className="ab-never">
              {NEVER.map((t) => (
                <li key={t}>
                  <X aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </section>

          <section className="ab-sec" aria-labelledby="ab-who">
            <div>
              <h2 id="ab-who">Who builds it</h2>
            </div>
            <div>
              <p className="ab-who">
                Ayush builds OSHunt. It is free while in public beta, with no paid plans. The code is public on GitHub, so you
                can read exactly how a rating is worked out, report a bug or send a fix.
              </p>
              <ul className="ab-links">
                <li>
                  <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
                    GitHub
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a href={REPO_ISSUES} target="_blank" rel="noopener noreferrer">
                    Report a bug
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a href={X_URL} target="_blank" rel="noopener noreferrer">
                    OSHunt on X
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                </li>
              </ul>
              <div className="ab-actions">
                <Link href="/hunt" className="ab-btn ab-btn-primary">
                  Find an issue
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link href="/coffee" className="ab-btn">
                  Buy me a coffee
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}

/* With a mouse, pointing at a line lights the matching part of the card, and the other way round. CSS only. */
const PAIRS = SOURCES.map(({ key }) => {
  const part = `.ab-card [data-f=${key}]`
  const line = `.ab-src li[data-k=${key}]`
  return `.ab:has(${line}:hover) ${part}{border-color:var(--ab-lime);background:rgba(168,255,62,.09)}
.ab:has(${part}:hover) ${line}{background:var(--ab-s2)}`
}).join("\n")

const css = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap');

/* The bar follows this page's width, as it does on the landing page. */
html:has(main.ab){--os-nav-w:1080px;--os-nav-pad:20px}

.ab{
  --ab-bg:var(--os-bg,#090909);--ab-s1:var(--os-s1,#0f0f10);--ab-s2:var(--os-s2,#151516);
  --ab-line:var(--os-line,#1d1d1f);--ab-line2:var(--os-line2,#2a2a2d);--ab-line3:var(--os-line3,#3a3a3f);
  --ab-fg:var(--os-fg,#ededed);--ab-body:var(--os-body,#c8c8cc);--ab-mut:var(--os-mut,#a1a1a8);
  --ab-lime:var(--os-ac,#a8ff3e);
  --ab-sans:'Inter',ui-sans-serif,system-ui,sans-serif;
  --ab-mono:'JetBrains Mono',ui-monospace,SFMono-Regular,monospace;
  --ab-ease:cubic-bezier(.23,1,.32,1);
  min-height:100vh;min-height:100svh;background:var(--ab-bg);color:var(--ab-body);font:400 14.5px/1.6 var(--ab-sans);overflow-x:clip;-webkit-font-smoothing:antialiased;
}
.ab *,.ab *::before,.ab *::after{box-sizing:border-box}
:where(.ab) h1,:where(.ab) h2,:where(.ab) h3{margin:0;font-family:var(--ab-mono);font-weight:600;color:var(--ab-fg);text-wrap:balance;overflow-wrap:break-word}
:where(.ab) p,:where(.ab) ul,:where(.ab) figure,:where(.ab) figcaption{margin:0;padding:0}
:where(.ab) ul{list-style:none}
:where(.ab) p,:where(.ab) li{text-wrap:pretty}
:where(.ab) a{color:inherit;text-decoration:none}
:where(.ab) b{font-weight:600}
.ab svg{flex:none;width:14px;height:14px}
.ab:focus{outline:none}
.ab :focus-visible{outline:2px solid var(--ab-lime);outline-offset:2px}

.ab-wrap{width:100%;max-width:1080px;margin-inline:auto;padding-left:max(20px,env(safe-area-inset-left));padding-right:max(20px,env(safe-area-inset-right))}

.ab-hero{display:grid;grid-template-columns:minmax(0,1fr);align-items:center;gap:32px;padding:calc(var(--os-nav,56px) + clamp(36px,7vh,68px)) 0 clamp(36px,5vw,60px)}
.ab-hero>*{min-width:0}
.ab-hero h1{max-width:21ch;font-size:clamp(27px,3.7vw,40px);line-height:1.24;letter-spacing:-.035em;word-spacing:-.14em}
.ab-gfi{display:inline-block;padding:0 .3em;border:1px solid rgba(57,211,83,.38);border-radius:6px;background:rgba(57,211,83,.09);color:#7ee787;font-size:.86em;line-height:1.36;white-space:nowrap;word-spacing:-.08em}
.ab-hero p{max-width:60ch;margin-top:16px;font-size:clamp(14.5px,1.2vw,16px);line-height:1.65}
.ab-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
.ab-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:7px 15px;border:1px solid var(--ab-line3);border-radius:6px;background:var(--ab-s1);font:500 13.5px/1.2 var(--ab-sans);color:var(--ab-fg);touch-action:manipulation;-webkit-user-select:none;user-select:none;transition:background-color .15s var(--ab-ease),border-color .15s var(--ab-ease),transform .1s var(--ab-ease)}
.ab-btn:active{transform:scale(.98)}
.ab-btn-primary{border-color:var(--ab-lime);background:var(--ab-lime);color:#0a0a0a}

.ab-sec{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;padding-block:clamp(36px,5vw,60px);border-top:1px solid var(--ab-line)}
.ab-sec>*{min-width:0}
.ab-sec h2{scroll-margin-top:calc(var(--os-nav,56px) + 16px);font-size:16px;line-height:1.4;letter-spacing:-.02em}
.ab-note{max-width:52ch;margin-top:8px;font-size:13px;color:var(--ab-mut)}

/* the example card and where its parts come from */
.ab-card{width:100%;max-width:520px;padding:15px 16px 12px;border:1px solid var(--ab-line2);border-radius:6px;background:var(--ab-s1)}
.ab-card figcaption{display:flex;justify-content:space-between;gap:12px;font:400 12px var(--ab-mono);color:var(--ab-mut)}
.ab-tag{padding:0 6px;border:1px solid var(--ab-line3);border-radius:4px;font:500 12px/1.6 var(--ab-sans)}
.ab-title{margin:8px 0 6px;font:600 15.5px/1.45 var(--ab-sans);color:var(--ab-fg)}
.ab-label{display:inline-block;padding:0 6px;border:1px solid rgba(57,211,83,.38);border-radius:4px;background:rgba(57,211,83,.09);font:500 12px/1.7 var(--ab-mono);color:#7ee787;white-space:nowrap}
.ab-facts{margin:12px -7px 0;padding-top:8px;border-top:1px solid var(--ab-line);font-size:13px}
.ab-facts>div,.ab-card-foot [data-f]{border:1px solid transparent;border-radius:4px;transition:border-color .15s var(--ab-ease),background-color .15s var(--ab-ease)}
.ab-facts>div{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:2px 12px;min-height:32px;padding:3px 6px}
.ab-facts dt{color:var(--ab-mut)}
.ab-facts dd{margin:0;color:var(--ab-fg)}
.ab-card-foot{display:flex;justify-content:flex-end;margin:8px -7px 0;padding-top:10px;border-top:1px solid var(--ab-line)}
.ab-card-foot [data-f]{display:inline-flex;min-height:28px;align-items:center;padding:0 6px}
.ab-level{display:inline-flex;align-items:center;gap:6px}
.ab-level i{width:7px;height:7px;border-radius:2px;background:#34d399}
.ab-odds{display:inline-flex;align-items:center;gap:7px}
.ab-odds b{font-weight:500;color:#6ee7b7}
.ab-strip{display:inline-flex;gap:2px}
.ab-strip i{width:4px;height:12px;border-radius:1px;background:#34d399}
.ab-strip i.ab-off{background:rgba(255,255,255,.2)}
.ab-bounty{font:600 12.5px var(--ab-mono);color:var(--ab-lime)}
.ab-draft{display:inline-flex;align-items:center;gap:6px;font:500 12.5px var(--ab-sans);color:var(--ab-fg);white-space:nowrap}

.ab-src li{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;padding:11px 9px;border-bottom:1px solid var(--ab-line);font-size:13.5px;transition:background-color .15s var(--ab-ease)}
.ab-src li:first-child{padding-top:0}
.ab-src li:last-child{padding-bottom:0;border-bottom:0}
.ab-sample{display:flex;align-items:center;min-height:22px;font-size:12.5px;color:var(--ab-fg)}

/* hairline grids: tools, and the two AI columns */
.ab-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:1px;overflow:hidden;border:1px solid var(--ab-line2);border-radius:6px;background:var(--ab-line2)}
.ab-grid>*{min-width:0;background:var(--ab-bg)}
.ab-tools a{display:flex;flex-direction:column;gap:4px;height:100%;padding:15px 16px;touch-action:manipulation;transition:background-color .15s var(--ab-ease)}
.ab-tools a:focus-visible{outline-offset:-2px}
.ab-tools b{display:flex;align-items:center;justify-content:space-between;gap:10px;font:600 14px var(--ab-mono);color:var(--ab-fg)}
.ab-tools b svg{color:var(--ab-mut);transition:transform .15s var(--ab-ease),color .15s var(--ab-ease)}
.ab-tools a span{font-size:13px;color:var(--ab-mut)}

.ab-ai>div{padding:14px 16px}
.ab-ai h3{margin-bottom:6px;font-size:13px}
.ab-ai li{padding:6px 0;border-top:1px solid var(--ab-line);font-size:13.5px}
.ab-fine{max-width:72ch;margin-top:12px;font-size:12.5px;color:var(--ab-mut)}
.ab-fine a{color:var(--ab-fg);text-decoration:underline;text-decoration-color:var(--ab-line3);text-underline-offset:4px;white-space:nowrap}

.ab-never li{display:flex;gap:11px;padding:10px 0;border-bottom:1px solid var(--ab-line);font-size:14px}
.ab-never li:first-child{padding-top:0}
.ab-never li:last-child{padding-bottom:0;border-bottom:0}
.ab-never svg{margin-top:4px;color:#ff7b72}

.ab-who{max-width:62ch}
.ab-links{display:flex;flex-wrap:wrap;gap:2px 20px;margin-top:10px}
.ab-links li{min-width:0}
.ab-links a{display:inline-flex;align-items:center;gap:4px;min-height:32px;font-weight:500;font-size:13.5px;color:var(--ab-fg);text-decoration:underline;text-decoration-color:var(--ab-line3);text-underline-offset:4px;overflow-wrap:anywhere}
.ab-links svg{color:var(--ab-mut)}
.ab-who~.ab-actions{margin-top:16px}

@media (min-width:640px){
  .ab-tools,.ab-ai{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ab-src li{grid-template-columns:150px minmax(0,1fr);gap:16px}
}
@media (min-width:920px){
  .ab-hero{grid-template-columns:minmax(0,1fr) 400px;gap:56px}
}
@media (min-width:880px){
  .ab-sec{grid-template-columns:240px minmax(0,1fr);gap:48px}
}
@media (hover:hover) and (pointer:fine){
  .ab-btn:hover{border-color:#4a4a50;background:var(--ab-s2)}
  .ab-btn-primary:hover{border-color:#bcff6a;background:#bcff6a}
  .ab-src li:hover{background:var(--ab-s2)}
  .ab-tools a:hover{background:var(--ab-s1)}
  .ab-tools a:hover b svg{color:var(--ab-lime);transform:translateX(2px)}
  .ab-fine a:hover,.ab-links a:hover{text-decoration-color:var(--ab-lime)}
}
@media (pointer:coarse){
  .ab-btn{min-height:44px}
  .ab-links a{min-height:40px}
}
@media (prefers-reduced-motion:reduce){
  .ab *{transition:none!important}
}

${PAIRS}
`