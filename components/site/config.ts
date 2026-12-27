/**
 * One place for the site's navigation and outside links, so the navbar, the footer and the landing page cannot drift apart.
 * Data only (no components), so server components can import it too.
 */

/**
 * Where "Buy me a coffee" goes. Set NEXT_PUBLIC_BMC_URL in your host's environment to your own page,
 * for example https://buymeacoffee.com/yourname. Until then the button opens the Buy Me a Coffee home page.
 * The button on /coffee and the one in the footer open it. Every other "Buy me a coffee" link on the site opens /coffee.
 */
export const BMC_URL = process.env.NEXT_PUBLIC_BMC_URL?.trim() || "https://buymeacoffee.com/takken"

/** The one public contact address, used by the contact page, the legal pages and /coffee. */
export const CONTACT_EMAIL = "hello.oshunt@gmail.com"

/**
 * The public address, used by the sitemap, robots.txt and the share image. Set NEXT_PUBLIC_SITE_URL in the host's environment
 * for a preview deploy or a new domain; without it this is the live site.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://oshunt.in").replace(/\/+$/, "")

export type NavIcon = "search" | "compass" | "trending" | "target" | "lens" | "bookmark" | "gauge" | "book" | "coffee"

export interface NavItem {
  href: string
  label: string
  /** One line that says when to use it, so a visitor can choose without opening anything. */
  desc: string
  icon: NavIcon
}

/** The four tools. They are the whole navbar. */
export const NAV_LINKS: NavItem[] = [
  { href: "/discovery", label: "Discovery", desc: "Describe the project you want in plain words and get matching repos.", icon: "compass" },
  { href: "/trending", label: "Trending", desc: "Most starred repos, or the best new ones from the last 7, 30 or 90 days.", icon: "trending" },
  { href: "/hunt", label: "Hunt", desc: "Open issues for your stack, by difficulty, bounty and repo activity.", icon: "target" },
  { href: "/gitlense", label: "GitLense", desc: "Paste a repo or issue link and get a plain-English briefing.", icon: "lens" },
]

/** Pages that belong to a signed-in account. They sit in the account menu, not on the bar. */
export const ACCOUNT_LINKS: NavItem[] = [
  { href: "/bookmarks", label: "Bookmarks", desc: "The repos and issues you saved.", icon: "bookmark" },
  { href: "/dashboard", label: "Dashboard", desc: "What you have used today and what is left.", icon: "gauge" },
]

export const HOW_IT_WORKS: NavItem = {
  href: "/howitworks",
  label: "How it works",
  desc: "The path from a search to a merged change, step by step.",
  icon: "book",
}

/** The four primary tools shown directly in the desktop navbar. */
export const PRIMARY_LINKS: NavItem[] = NAV_LINKS

/** Supporting pages shown under the desktop More menu. */
export const MORE_LINKS: NavItem[] = [
  { href: "/features", label: "Features", desc: "See what OSHunt can help you find and explain.", icon: "book" },
  { href: "/faq", label: "FAQ", desc: "Answers to common questions about OSHunt.", icon: "book" },
  { href: "/about", label: "About", desc: "Why OSHunt exists and how the project works.", icon: "book" },
  { href: "/contact", label: "Contact", desc: "Get in touch with the OSHunt team.", icon: "book" },
  HOW_IT_WORKS,
]

export interface NavGroup {
  short: string
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  { short: "tools", label: "Tools", items: NAV_LINKS },
  { short: "learn", label: "Learn", items: MORE_LINKS },
  { short: "account", label: "Your space", items: ACCOUNT_LINKS },
]

export const SUPPORT_LINK: NavItem = {
  href: "/coffee",
  label: "Buy me a coffee",
  desc: "OSHunt is free. A coffee pays for the servers and the models.",
  icon: "coffee",
}

export const FOOTER_COLUMNS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  {
    title: "Services",
    links: NAV_LINKS.map(({ href, label }) => ({ href, label })),
  },
  {
    title: "Resources",
    links: [
      { href: "/howitworks", label: "How it works" },
      { href: "/features", label: "Features" },
      { href: "/faq", label: "FAQ" },
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of Service" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/privacy#cookies", label: "Cookies" },
    ],
  },
  {
    title: "Get started",
    links: [
      { href: "/login", label: "Log in" },
      { href: "/signin", label: "Create account" },
      { href: "/coffee", label: "Support OSHunt" },
    ],
  },
]

/** True when `pathname` is on `href` or inside it. */
export function isActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false
  return pathname === href || pathname.startsWith(`${href}/`)
}