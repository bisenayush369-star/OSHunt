import type { ReactNode } from "react"
import Link from "next/link"
import Navbar from "@/components/ui/Navbar"
import { CONTACT_EMAIL } from "@/components/site/config"

/**
 * The one layout for the legal pages: a title, the date, a short contents list and numbered sections of plain text.
 * No cards, icons or tools. A page only supplies its words. The footer comes from the layout, like every other page.
 */

export interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

/** A link inside legal text. Paths use the router, web addresses open in a new tab, mailto links just work. */
export function A({ href, children }: { href: string; children: ReactNode }) {
  const className = "os-link os-focus rounded-sm"
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    )
  }
  const external = /^https?:/.test(href)
  return (
    <a href={href} className={className} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  )
}

export function Email() {
  return <A href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</A>
}

export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <>
      <Navbar />
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] pt-16 text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[720px] pb-24 pt-12 sm:pt-16">
          <h1 className="os-display text-[28px] leading-[1.15] sm:text-[34px]">{title}</h1>
          <p className="mt-3 text-[13px] text-[var(--os-mut)]">Last updated {updated}</p>
          <div className="mt-6 max-w-[70ch] text-pretty text-[14px] leading-[1.75] [&_p+p]:mt-3">{intro}</div>

          <nav aria-label="Contents" className="mt-8 border-y border-[color:var(--os-line)] py-5">
            <h2 className="text-[13px] font-semibold text-[var(--os-fg)]">Contents</h2>
            <ol className="mt-3 grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
              {sections.map((section, i) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="os-focus rounded-sm text-[var(--os-body)] underline decoration-[color:var(--os-line3)] underline-offset-[5px] transition-colors hover:text-[var(--os-fg)] hover:decoration-[color:var(--os-ac)]">
                    {i + 1}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {sections.map((section, i) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="mt-10 scroll-mt-24">
              <h2 id={`${section.id}-title`} className="text-[17px] font-semibold text-[var(--os-fg)]">
                {i + 1}. {section.title}
              </h2>
              <div className="mt-3 max-w-[70ch] text-pretty text-[14px] leading-[1.75] [&_li]:pl-1 [&_p+p]:mt-3 [&_p+ul]:mt-3 [&_ul+p]:mt-3 [&_strong]:font-semibold [&_strong]:text-[var(--os-fg)] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
                {section.body}
              </div>
            </section>
          ))}
        </div>
      </main>
    </>
  )
}