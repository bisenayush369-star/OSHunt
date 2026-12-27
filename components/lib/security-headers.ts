/**
 * Response headers that cost nothing and block whole classes of attack.
 * Middleware adds them to the API routes it already handles. To cover every page, add this to next.config.ts:
 *
 *   import { SECURITY_HEADERS, CSP_REPORT_ONLY } from "./components/lib/security-headers"
 *   async headers() {
 *     return [{ source: "/:path*", headers: [...SECURITY_HEADERS, CSP_REPORT_ONLY] }]
 *   }
 */
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  // allow-popups keeps a sign-in popup working while still cutting the page off from other sites' windows.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // The parts of a Content-Security-Policy that cannot break a page: no framing, no plugins, no <base> hijack.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
] as const

/**
 * The full policy, in report-only mode: the browser logs what it would block and blocks nothing.
 * Browse the site with the console open for a few days. When it is quiet, change the key to
 * "Content-Security-Policy" to enforce it (a second policy header adds to the one above, it does not replace it).
 * 'unsafe-inline' stays for scripts because Next.js writes small inline scripts; a nonce-based policy needs middleware on every page.
 */
export const CSP_REPORT_ONLY = {
  key: "Content-Security-Policy-Report-Only",
  value: [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://api.github.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; "),
} as const