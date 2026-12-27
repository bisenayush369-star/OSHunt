import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowRight, Check, ChevronDown } from "lucide-react"
import Navbar from "@/components/ui/Navbar"
import { CONTACT_EMAIL } from "@/components/site/config"
import { LegalNav } from "@/components/site/legal-nav"

export interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

/** A link inside a legal page: a page of this site, or an address elsewhere (opens in a new tab). */
export function A({ href, children }: { href: string; children: ReactNode }) {
  if (/^https?:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="os-link os-focus rounded-sm">
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className="os-link os-focus rounded-sm">
      {children}
    </Link>
  )
}

export function Email() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="os-link os-focus rounded-sm">
      {CONTACT_EMAIL}
    </a>
  )
}

interface LegalPageProps {
  title: string
  /** Shown as written, for example "December 19, 2026". */
  updated: string
  intro: ReactNode
  /** The short version: three to five plain sentences. */
  summary?: string[]
  sections: LegalSection[]
  /** The other legal page, linked at the bottom. */
  related?: { href: string; label: string }
}

/** Plain paragraphs, lists and bold text from a section body get one consistent look. */
const PROSE = [
  "mt-4 max-w-[68ch] text-[14px] leading-[1.75] text-[var(--os-mut)]",
  "[&_p+p]:mt-3 [&_p+ul]:mt-3 [&_ul+p]:mt-3 [&_ul]:space-y-2.5",
  "[&_li]:relative [&_li]:pl-4",
  "[&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:top-[0.78em] [&_li]:before:h-[3px] [&_li]:before:w-[3px] [&_li]:before:bg-[var(--os-mut)] [&_li]:before:content-['']",
  "[&_strong]:font-semibold [&_strong]:text-[var(--os-fg)]",
].join(" ")

const CARD = "rounded-md border border-[color:var(--os-line2)] bg-[var(--os-s1)]"

export function LegalPage({ title, updated, intro, summary, sections, related }: LegalPageProps) {
  const items = sections.map(({ id, title: sectionTitle }) => ({ id, title: sectionTitle }))

  return (
    <>
      <Navbar />
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] pt-16 text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[1080px] pb-24 pt-12 sm:pt-16">
          <header className="max-w-[720px]">
            <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--os-ac)]">Legal</p>
            <h1 className="os-display mt-3 text-balance text-[30px] leading-[1.12] sm:text-[40px]">{title}</h1>
            <p className="mt-3 text-[13px] text-[var(--os-mut)]">Last updated {updated}</p>
            <div className="mt-6 max-w-[62ch] space-y-3 text-[15px] leading-[1.7] text-[var(--os-mut)]">{intro}</div>
          </header>

          {summary && summary.length > 0 ? (
            <section aria-labelledby="short-version" className={`${CARD} mt-8 max-w-[720px] p-5 sm:p-6`}>
              <h2 id="short-version" className="text-[14px] font-semibold text-[var(--os-fg)]">
                The short version
              </h2>
              <ul className="mt-3 space-y-2.5">
                {summary.map((line) => (
                  <li key={line} className="flex items-start gap-3 text-[14px] leading-[1.6] text-[var(--os-body)]">
                    <Check aria-hidden="true" className="mt-[3px] h-4 w-4 shrink-0 text-[var(--os-ac)]" strokeWidth={2} />
                    <span className="min-w-0">{line}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[12px] leading-[1.6] text-[var(--os-mut)]">This is only a summary. The full text below is what applies.</p>
            </section>
          ) : null}

          <div className="mt-12 grid gap-8 lg:grid-cols-[220px_minmax(0,720px)] lg:gap-16">
            <div className="hidden lg:block">
              <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pr-2">
                <LegalNav items={items} />
              </div>
            </div>

            <div className="min-w-0">
              <details className={`${CARD} group mb-10 lg:hidden`}>
                <summary className="os-focus flex cursor-pointer list-none items-center justify-between gap-3 rounded-md px-4 py-3 text-[13px] font-medium text-[var(--os-fg)] [&::-webkit-details-marker]:hidden">
                  On this page
                  <ChevronDown aria-hidden="true" className="h-4 w-4 text-[var(--os-mut)] transition-transform duration-150 group-open:rotate-180" />
                </summary>
                <ol className="border-t border-[color:var(--os-line2)] px-4 py-2">
                  {items.map((item, index) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className="os-focus flex touch-manipulation gap-3 py-2 text-[13px] leading-[1.45] text-[var(--os-mut)] [-webkit-tap-highlight-color:transparent] active:text-[var(--os-fg)]"
                      >
                        <span aria-hidden="true" className="w-5 shrink-0 tabular-nums opacity-70">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0">{item.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </details>

              <div className="space-y-12">
                {sections.map((section, index) => (
                  <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
                    <h2 id={`${section.id}-title`} className="flex items-baseline gap-3 text-[19px] font-semibold leading-[1.3] text-[var(--os-fg)]">
                      <span aria-hidden="true" className="w-6 shrink-0 text-[13px] font-medium tabular-nums text-[var(--os-mut)]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 text-balance">{section.title}</span>
                    </h2>
                    <div className={PROSE}>{section.body}</div>
                  </section>
                ))}
              </div>

              <section aria-labelledby="legal-questions" className={`${CARD} mt-16 p-5 sm:p-6`}>
                <h2 id="legal-questions" className="text-[15px] font-semibold text-[var(--os-fg)]">
                  Questions about this page?
                </h2>
                <p className="mt-2 text-[14px] leading-[1.7] text-[var(--os-mut)]">
                  Write to <Email />.
                </p>
                {related ? (
                  <Link
                    href={related.href}
                    className="os-focus group mt-4 inline-flex min-h-10 touch-manipulation items-center gap-2 rounded-md border border-[color:var(--os-line2)] px-3.5 text-[13px] font-medium text-[var(--os-fg)] transition-colors duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-[var(--os-s2)] active:bg-[var(--os-s3)]"
                  >
                    {related.label}
                    <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                ) : null}
              </section>
            </div>
          </div>
        </div>
      </main>
    </>
  )
}