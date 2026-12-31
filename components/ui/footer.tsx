import Image from "next/image"
import Link from "next/link"
import { FOOTER_COLUMNS, SUPPORT_LINK } from "@/components/site/config"
import Wordmark from "@/components/site/wordmark"
import { GITHUB_URL, X_URL } from "@/lib/site-urls"

/** Brand icons from Simple Icons (CC0). They take the colour of the text, so no image filters are needed. */
const SOCIAL = [
  {
    href: X_URL,
    label: "OSHunt on X",
    path: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
  },
  {
    href: GITHUB_URL,
    label: "OSHunt on GitHub",
    path: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  },
]

/**
 * The first three columns of the shared config (tools, learn, legal), with the coffee link added under the tools,
 * so the footer and the navbar cannot drift apart. "Get started" is left out: the navbar already has it.
 */
const COLUMNS = FOOTER_COLUMNS.slice(0, 3).map((column, index) =>
  index === 0 ? { ...column, links: [...column.links, { href: SUPPORT_LINK.href, label: SUPPORT_LINK.label }] } : column,
)

const linkClass =
  "os-focus inline-flex min-h-11 touch-manipulation items-center rounded-sm text-[13px] font-medium leading-[1.2] tracking-[-0.13px] [@media(pointer:fine)]:min-h-8 transition-colors duration-150 [-webkit-tap-highlight-color:transparent] hover:text-[var(--os-fg,#ededed)] active:text-[var(--os-fg,#ededed)]"

export default function Footer() {
  return (
    <footer className="os-sans border-t border-[color:var(--os-line,#1d1d1f)] bg-[var(--os-bg,#090909)] text-[var(--os-mut,#a1a1a8)]">
      <div className="mx-auto w-full max-w-[1263px] px-4 pb-[calc(64px+env(safe-area-inset-bottom,0px))] pt-[64px] sm:px-[32px]">
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:justify-between">
          <Link
            href="/"
            aria-label="OSHunt home"
            className="os-focus -ml-1 inline-flex touch-manipulation items-center gap-3 rounded-md p-1 [-webkit-tap-highlight-color:transparent]"
          >
            {/* white.png has an opaque black background; screen blending drops it into the footer colour. */}
            <Image src="/white.png" alt="" width={36} height={36} className="h-9 w-9 mix-blend-screen" />
            <Wordmark className="text-[22px]" />
          </Link>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-12 gap-y-4">
            {COLUMNS.map((column) => (
              <ul key={column.title} aria-label={column.title} className="min-w-0">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <Link href={link.href} className={linkClass}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </nav>
        </div>

        <div className="mt-8 border-t border-[color:var(--os-line,#1d1d1f)] pt-6">
          <div className="flex items-center justify-between gap-4">
            <p className="flex min-w-0 flex-wrap gap-x-1.5 text-[12px] leading-[1.2] tracking-[-0.12px]">
              <span className="whitespace-nowrap">&copy; {new Date().getFullYear()} OSHunt.</span>
              <span className="whitespace-nowrap">All rights reserved.</span>
            </p>
            <ul className="-mr-2.5 flex items-center">
              {SOCIAL.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    className="os-focus flex h-11 w-11 [@media(pointer:fine)]:h-10 [@media(pointer:fine)]:w-10 touch-manipulation items-center justify-center rounded-md text-[var(--os-mut,#a1a1a8)] transition-colors duration-150 [-webkit-tap-highlight-color:transparent] hover:text-[var(--os-fg,#ededed)] active:text-[var(--os-fg,#ededed)]"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current">
                      <path d={item.path} />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  )
}