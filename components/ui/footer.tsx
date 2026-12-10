import Link from "next/link"
import { Coffee, Heart } from "lucide-react"
import "@/components/site/site.css"
import { BMC_URL, FOOTER_COLUMNS } from "@/components/site/config"
import { SiteFonts } from "@/components/site/fonts"
import { BrandLockup } from "@/components/site/mark"
import { GitHubIcon, XIcon } from "@/components/site/social-icons"
import { GITHUB_URL, X_URL } from "@/lib/site-urls"

/** The one footer. A server component: links and text only. */
export default function Footer() {
  return (
    <>
    <SiteFonts />
    <footer className="os-sans border-t border-[color:var(--os-line)] bg-[var(--os-bg)]">
      <div className="os-wrap py-12 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_2fr]">
          <div className="max-w-sm">
            <Link href="/" aria-label="OSHunt home" className="os-focus inline-flex rounded-md text-[var(--os-fg)]">
              <BrandLockup mono />
            </Link>
            <p className="mt-4 text-[13px] leading-[1.7] text-[var(--os-mut)]">
              Open source issues worth solving. Spend less time hunting, more time shipping.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <a href={BMC_URL} target="_blank" rel="noopener noreferrer" className="os-btn os-btn-line os-btn-sm">
                <Coffee aria-hidden="true" />
                Buy me a coffee
              </a>
              <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label="OSHunt on GitHub (opens in a new tab)" className="os-iconlink os-focus">
                <GitHubIcon />
              </a>
              <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label="OSHunt on X (opens in a new tab)" className="os-iconlink os-focus">
                <XIcon />
              </a>
            </div>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h2 className="os-eyebrow">{column.title}</h2>
                <ul className="mt-4 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="os-focus inline-flex min-h-6 items-center rounded-sm text-[13px] text-[var(--os-body)] transition-colors hover:text-[var(--os-fg)]">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-12 border-t border-[color:var(--os-line)] pt-6 text-[13px] text-[var(--os-mut)]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} OSHunt. All rights reserved.</p>
            <p className="inline-flex items-center gap-1.5">
              Built with <Heart role="img" aria-label="love" className="h-3.5 w-3.5 fill-[var(--os-ac)] text-[var(--os-ac)]" /> by Ayush for open source contributors
            </p>
          </div>
          <p className="mt-2 text-[12px]">Logos belong to their owners and are shown only to name the tools they stand for.</p>
        </div>
      </div>
    </footer>
    </>
  )
}