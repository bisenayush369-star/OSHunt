import type { MetadataRoute } from "next"
import { SITE_URL } from "@/components/site/config"

// Public pages are open to everyone. Pages that need an account, the sign-in pages and the API stay out of search results.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/bookmarks", "/dashboard", "/login", "/signin"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}