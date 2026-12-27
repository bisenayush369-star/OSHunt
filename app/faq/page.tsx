import type { CSSProperties, ReactNode } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import Navbar from "@/components/ui/Navbar"
import { CONTACT_EMAIL } from "@/components/site/config"
import { BOOKMARK_LIMITS } from "@/components/lib/bookmarks/config"

export const metadata: Metadata = {
  title: "FAQ | OSHunt",
  description: "Short answers about what OSHunt does, what it costs, what it keeps about you, and what to do when something goes wrong.",
}

interface Item {
  id: string
  q: string
  a: ReactNode
}

const link = "os-link os-focus rounded-sm"

const Mail = () => (
  <a href={`mailto:${CONTACT_EMAIL}`} className={link}>
    {CONTACT_EMAIL}
  </a>
)

/**
 * Every answer describes how OSHunt behaves today. The tool names and the limits come from the tools themselves:
 * the bookmark limit is read from the bookmark settings, and the daily numbers are shown on the dashboard, so none of
 * them can drift out of date on this page.
 */
const ITEMS: Item[] = [
  {
    id: "what",
    q: "What is OSHunt?",
    a: (
      <p>
        OSHunt helps you find open-source work you can finish: a project to look at, an issue to pick, and a plain-English briefing on the repo before you start. It has four tools, Discovery, Trending, Hunt and GitLense.{" "}
        <Link href="/howitworks" className={link}>
          How it works
        </Link>{" "}
        shows how they fit together.
      </p>
    ),
  },
  {
    id: "account",
    q: "Do I need an account?",
    a: (
      <p>
        Yes. All four tools need a free account. You can sign up with an email address, or sign in with GitHub or Google.
      </p>
    ),
  },
  {
    id: "github-account",
    q: "Do I need a GitHub account?",
    a: (
      <>
        <p>
          Not to sign up. Email and Google work too. The tools read data from GitHub for you, so if one says &ldquo;Connect GitHub to continue&rdquo;, sign in with GitHub and try again.
        </p>
        <p>
          OSHunt asks GitHub for your basic profile and email only. It does not ask for your private repositories, and it cannot change anything on your account.
        </p>
      </>
    ),
  },
  {
    id: "discovery",
    q: "What does Discovery do?",
    a: (
      <p>
        You describe the project you want in a sentence, such as &ldquo;a self-hosted Notion alternative in TypeScript&rdquo;. Discovery reads it with plain rules, not AI, shows what it understood so you can remove any part, and searches GitHub. Each result says how it matched, how dependable it looks and how to start it.
      </p>
    ),
  },
  {
    id: "trending",
    q: "What does Trending show?",
    a: (
      <p>
        Ranked GitHub repositories. Popular lists the most starred repos of all time. New lists repos created in the last 7, 30 or 90 days, ranked by stars. You can also search any repo, and open one to see its stars over time, its activity, its languages and how to run it. Trending does not use AI, and stars, forks and dates are GitHub&apos;s.
      </p>
    ),
  },
  {
    id: "hunt",
    q: "How does Hunt find issues?",
    a: (
      <p>
        Pick up to six languages, frameworks or tools, and a difficulty from Easy to Extreme. Hunt searches GitHub for open issues that carry that level&apos;s labels, such as good first issue or advanced. Maintainers set those labels and projects use them differently, so treat difficulty as a guide.
      </p>
    ),
  },
  {
    id: "merge-odds",
    q: "What are merge odds?",
    a: (
      <p>
        A guide to how a repo has treated pull requests from outside contributors lately: how often they were merged and how fast. A repo with too little history gets no rating, and a good record does not promise that yours will be merged. &ldquo;Active repos only&rdquo; hides repos where no pull request was merged in the last 6 months.
      </p>
    ),
  },
  {
    id: "bounties",
    q: "How does Hunt know about bounties?",
    a: (
      <p>
        It reads the amount from the issue text. It cannot see whether a bounty is still open, so check the issue before you start. Turn on &ldquo;Paid bounties&rdquo; to see only those issues, or sort by biggest bounty.
      </p>
    ),
  },
  {
    id: "proposal",
    q: "What does Draft proposal do?",
    a: (
      <p>
        It writes a short comment you can use to ask to work on an issue: that you would like to take it, what you understand the problem to be, and how you plan to fix it. It is a starting point. Edit it, then post it on GitHub yourself.
      </p>
    ),
  },
  {
    id: "gitlense",
    q: "What does GitLense do?",
    a: (
      <p>
        Paste a link to a GitHub repo, issue or pull request. GitLense reads the file tree, the docs and the files most worth opening, then writes an overview and a roadmap from fork to merged pull request for your level: Explorer, Architect or Veteran. A chat that already knows the repo answers follow-up questions. It works on public repositories only.
      </p>
    ),
  },
  {
    id: "ai",
    q: "Can I trust the AI answers?",
    a: (
      <p>
        Use them as a guide. Draft proposal and GitLense use AI language models, which can be wrong. GitLense checks every file path against the repo&apos;s file tree, but read what it says against the issue and the code before you rely on it. Discovery and Trending do not use AI.
      </p>
    ),
  },
  {
    id: "github-changes",
    q: "Can OSHunt open an issue or send a pull request for me?",
    a: (
      <p>
        No. OSHunt never changes anything on GitHub. It cannot open an issue, post a comment or send a pull request. You do that on GitHub yourself.
      </p>
    ),
  },
  {
    id: "free",
    q: "Is OSHunt free?",
    a: (
      <p>
        Yes. There are no paid plans. Every account has a daily allowance of GitHub reads and AI answers, so the running costs stay fair. If OSHunt saved you time, you can{" "}
        <Link href="/coffee" className={link}>
          buy me a coffee
        </Link>
        . It pays for the servers and the models.
      </p>
    ),
  },
  {
    id: "allowance",
    q: "What uses the daily allowance?",
    a: (
      <>
        <p>
          GitHub reads: each Discovery or Hunt search (each page of results counts), each typed Trending search, each repo you open in Discovery or Trending, and each GitLense briefing.
        </p>
        <p>
          AI answers: each GitLense briefing, file explanation and chat answer, and each Hunt Draft proposal.
        </p>
        <p>The Popular and New lists in Trending, your bookmarks and the dashboard are free.</p>
      </>
    ),
  },
  {
    id: "reset",
    q: "How much do I get, and when does it reset?",
    a: (
      <p>
        The{" "}
        <Link href="/dashboard" className={link}>
          dashboard
        </Link>{" "}
        shows what you have used, what is left and when it resets. The allowance starts at your first use and resets 24 hours later. A per-minute limit also stops a burst of requests from using it all at once. When an allowance runs out, the tool tells you, and your bookmarks stay available.
      </p>
    ),
  },
  {
    id: "bookmarks",
    q: "What are bookmarks?",
    a: (
      <p>
        The bookmark button on Discovery, Trending and Hunt saves a repo or an issue to your account. A bookmark keeps the details as you saved them, so it reads the same later, and you open your list from the account menu. You can keep up to {BOOKMARK_LIMITS.maxItemsPerUser}.
      </p>
    ),
  },
  {
    id: "stored",
    q: "What does OSHunt store about me?",
    a: (
      <p>
        Your account details (your email and a hashed password, or your GitHub or Google sign-in details), your bookmarks, the preferences you set when you start, and how much of today&apos;s allowance you have used. The{" "}
        <Link href="/privacy" className={link}>
          privacy policy
        </Link>{" "}
        lists everything.
      </p>
    ),
  },
  {
    id: "private-repos",
    q: "Can OSHunt see my private repositories?",
    a: (
      <p>
        No. It asks GitHub for your basic profile and email only, and GitLense cannot read private repositories. OSHunt works from GitHub&apos;s public data.
      </p>
    ),
  },
  {
    id: "ai-data",
    q: "Where does my text go when I use the AI features?",
    a: (
      <p>
        To an AI model provider. OSHunt sends what you type plus public repository and issue content from GitHub, and picks between providers automatically. The{" "}
        <Link href="/privacy#ai" className={link}>
          privacy policy
        </Link>{" "}
        lists them. Please do not type passwords, private code or other people&apos;s personal data.
      </p>
    ),
  },
  {
    id: "delete",
    q: "How do I delete my account or my data?",
    a: (
      <p>
        Email <Mail /> from the address on your account and ask for a copy of your data, a correction or deletion. We aim to reply within a week. To take back OSHunt&apos;s access to GitHub, remove it in GitHub under Settings, Applications.
      </p>
    ),
  },
  {
    id: "connect-github",
    q: "A tool says “Connect GitHub to continue”. What now?",
    a: (
      <p>
        That tool reads data from GitHub for you and could not find GitHub access for your account. Sign in with GitHub and try again. If it keeps happening, write to <Mail />.
      </p>
    ),
  },
  {
    id: "github-limit",
    q: "A tool says GitHub is limiting requests.",
    a: (
      <p>
        GitHub caps how many requests an app can send. Wait for the time shown and try again. This is separate from your OSHunt allowance.
      </p>
    ),
  },
  {
    id: "contact",
    q: "I found a bug or have an idea. Who do I tell?",
    a: (
      <p>
        Use the{" "}
        <Link href="/contact" className={link}>
          contact page
        </Link>{" "}
        or write to <Mail />.
      </p>
    ),
  },
]

/** The header and the list rise in once. It does not run at all when the visitor asks for less motion. */
const RISE_CSS =
  "@media (prefers-reduced-motion: no-preference) { .fq-rise { animation: fq-rise 480ms var(--os-ease, ease-out) both; animation-delay: calc(var(--i, 0) * 55ms); } } @keyframes fq-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }"

const rise = (i: number) => ({ "--i": i }) as CSSProperties

/** A plus that becomes a minus when its row is open: the upright bar turns flat and lies over the other one. */
function Plus() {
  return (
    <span aria-hidden="true" className="relative block size-[14px] shrink-0 text-[var(--os-ac)]">
      <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-current" />
      <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-current transition-transform duration-200 ease-[var(--os-ease)] group-open:rotate-90 motion-reduce:transition-none" />
    </span>
  )
}

export default function FaqPage() {
  return (
    <>
      <Navbar />
      <style>{RISE_CSS}</style>
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] pt-16 text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[760px] pb-24 pt-14 sm:pt-20">
          <header className="fq-rise text-center" style={rise(0)}>
            <h1 className="os-display text-[44px] sm:text-[60px]">FAQ</h1>
            <p className="mx-auto mt-5 max-w-[36ch] text-balance text-[17px] leading-[1.5] text-[var(--os-mut)] sm:text-[19px]">
              Everything you need to know about OSHunt.
            </p>
          </header>

          <div className="fq-rise mt-10 border-t border-[color:var(--os-line)] sm:mt-14" style={rise(1)}>
            {ITEMS.map((item) => (
              <details key={item.id} className="group border-b border-[color:var(--os-line)]">
                <summary className="os-focus flex min-h-[72px] cursor-pointer touch-manipulation list-none items-center gap-6 px-2 py-5 text-[17px] font-semibold leading-[1.3] text-[var(--os-fg)] transition-colors duration-150 [-webkit-tap-highlight-color:transparent] [&::-webkit-details-marker]:hidden hover:bg-[var(--os-s1)] active:bg-[var(--os-s1)] sm:text-[19px]">
                  <Plus />
                  <span className="min-w-0 flex-1 text-pretty">{item.q}</span>
                </summary>
                <div id={item.id} className="max-w-[66ch] scroll-mt-40 space-y-3 pb-7 pl-[46px] pr-3 text-[15px] leading-[1.75] text-[var(--os-mut)] sm:text-[16px]">
                  {item.a}
                </div>
              </details>
            ))}
          </div>

          <p className="fq-rise mx-auto mt-10 max-w-[62ch] text-center text-[14px] leading-[1.7] text-[var(--os-mut)]" style={rise(2)}>
            Not here? Use the{" "}
            <Link href="/contact" className={link}>
              contact page
            </Link>{" "}
            or write to <Mail />. For what each tool offers, see{" "}
            <Link href="/features" className={link}>
              Features
            </Link>
            .
          </p>
        </div>
      </main>
    </>
  )
}