import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight, Coffee } from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { BMC_URL, CONTACT_EMAIL } from "@/components/site/config"

export const metadata: Metadata = {
  title: "Buy me a coffee | OSHunt",
  description: "OSHunt is free and has no paid plans. A coffee helps pay for the servers and the AI behind GitLense.",
}

/** What the money covers. Plain statements only: no prices, no tiers, no numbers that could go stale. */
const WHERE_IT_GOES = [
  {
    term: "Hosting and database",
    text: "The site, its API, and the bookmarks and usage counts that belong to your account.",
  },
  {
    term: "AI",
    text: "Every GitLense briefing and chat answer is a call to a language model, and each call has a cost. Free accounts have daily limits so the bill stays fair.",
  },
]

export default function CoffeePage() {
  return (
    <>
      <Navbar />
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] pt-16 text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[760px] pb-24 pt-12 sm:pt-16">
          <h1 className="os-display text-[28px] leading-[1.15] sm:text-[34px]">Buy me a coffee</h1>
          <p className="mt-4 max-w-[58ch] text-[15px] leading-[1.7] text-[var(--os-mut)]">
            OSHunt is free and has no paid plans. If it saved you time, a coffee helps pay for what it runs on.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href={BMC_URL} target="_blank" rel="noopener noreferrer" className="os-btn os-btn-primary os-btn-lg">
              <Coffee aria-hidden="true" />
              Buy me a coffee
              <ArrowUpRight aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <p className="text-[13px] leading-[1.6] text-[var(--os-mut)]">Opens Buy Me a Coffee. The payment happens there.</p>
          </div>

          <section aria-labelledby="goes-title" className="mt-14">
            <h2 id="goes-title" className="text-[17px] font-semibold text-[var(--os-fg)]">
              Where it goes
            </h2>
            <dl className="mt-4 divide-y divide-[color:var(--os-line)] border-y border-[color:var(--os-line)]">
              {WHERE_IT_GOES.map((item) => (
                <div key={item.term} className="grid gap-1 py-4 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6">
                  <dt className="text-[14px] font-semibold text-[var(--os-fg)]">{item.term}</dt>
                  <dd className="text-[13px] leading-[1.7] text-[var(--os-mut)]">{item.text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="know-title" className="mt-12">
            <h2 id="know-title" className="text-[17px] font-semibold text-[var(--os-fg)]">
              Good to know
            </h2>
            <div className="mt-3 max-w-[62ch] space-y-3 text-[13px] leading-[1.7] text-[var(--os-mut)]">
              <p>A coffee is a voluntary gift, not the purchase of a product.</p>
              <p>Buy Me a Coffee handles the payment. OSHunt never sees or stores your card details.</p>
              <p>
                See what you have used today on the{" "}
                <Link href="/dashboard" className="os-link os-focus rounded-sm">
                  dashboard
                </Link>
                . Questions about a payment can go to{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="os-link os-focus rounded-sm">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}