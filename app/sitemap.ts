import type { MetadataRoute } from "next"
import { MORE_LINKS, NAV_LINKS, SITE_URL, SUPPORT_LINK } from "@/components/site/config"

// Public pages only, taken from the same config as the navbar and the footer: a page added there reaches the sitemap too, and
// pages behind an account (Bookmarks, Dashboard) never do. No dates or priorities: they would be guesses, and search engines ignore them.
const LEGAL = ["/terms", "/privacy"]

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", ...NAV_LINKS.map((link) => link.href), ...MORE_LINKS.map((link) => link.href), SUPPORT_LINK.href, ...LEGAL]
  return [...new Set(paths)].map((path) => ({ url: path === "/" ? SITE_URL : `${SITE_URL}${path}` }))
}