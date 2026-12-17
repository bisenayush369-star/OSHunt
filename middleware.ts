import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { checkRateLimit, clientIp } from "@/components/lib/ratelimit";
import { SECURITY_HEADERS } from "@/components/lib/security-headers";
import { COOKIES, verifyKnock, verifySession } from "@/components/lib/admin/session";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

// Same address detection as every API route (components/lib/ratelimit.ts). The first x-forwarded-for entry used here
// before is whatever the visitor typed, so anyone could dodge the limit by changing it on every request.
const getClientIp = (request: NextRequest) => clientIp(request);

/**
 * Rate limits by kind of endpoint. Each group has its own bucket, so a burst of searches no longer uses up
 * somebody's allowance for signing in. Sign-in, sign-up and password reset also have database-backed limits
 * of their own (components/lib/security.ts); these are the outer wall.
 */
const LIMIT_GROUPS: Array<{ name: string; limit: number; test: (path: string) => boolean }> = [
  {
    name: "auth",
    limit: 10,
    test: (p) =>
      p === "/api/register" ||
      p.startsWith("/api/auth/forgot-password") ||
      p.startsWith("/api/auth/reset-password") ||
      p.startsWith("/api/auth/callback/credentials"),
  },
  { name: "contact", limit: 5, test: (p) => p.startsWith("/api/contact") },
  {
    // Every route here needs a signed-in person with their own quota, so this is only a wall against floods.
    // It is high on purpose: a classroom or a college network shares one address.
    name: "ai",
    limit: 60,
    test: (p) =>
      /^\/api\/(chat|gitlense|issues|gems|proposal|repo-insight|repo-qna|profile-checkup|diagnostic|explain|profile-overview)(\/|$)/.test(p),
  },
  {
    name: "default",
    limit: RATE_LIMIT_MAX_REQUESTS,
    test: (p) =>
      p.startsWith("/api/github/") ||
      p.startsWith("/api/onboard") ||
      // The old single-bookmark route. The new /api/bookmarks has its own per-user limits and is not counted here.
      p === "/api/bookmark" ||
      p.startsWith("/api/bookmark/") ||
      p.startsWith("/api/analysis") ||
      p.startsWith("/analysis") ||
      p === "/login",
  },
];

function withSecurityHeaders(response: NextResponse) {
  for (const { key, value } of SECURITY_HEADERS) response.headers.set(key, value);
  return response;
}

/** A browser always says where a request came from. A write that names another site is refused. */
function isCrossSiteWrite(request: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false; // curl and server-to-server calls carry no Origin
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

function addAdminHeaders(response: NextResponse) {
  response.headers.set("x-robots-tag", "noindex, nofollow");
  response.headers.set("cache-control", "no-store, private, max-age=0");
  return response;
}

function denyAdminAccess(request: NextRequest) {
  const response = request.nextUrl.pathname.startsWith("/api/")
    ? NextResponse.json({ error: "Not found" }, { status: 404 })
    : new NextResponse("Not Found", { status: 404, statusText: "Not Found" });

  return addAdminHeaders(response);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (pathname === "/api/admin/gate") {
      return addAdminHeaders(NextResponse.next());
    }

    const gateCookie = request.cookies.get(COOKIES.knock)?.value;
    const sessionCookie = request.cookies.get(COOKIES.admin)?.value;
    const hasValidKnock = await verifyKnock(gateCookie);
    const hasValidSession = await verifySession(sessionCookie);
    const localDevBypass = process.env.NODE_ENV !== "production";

    if (pathname === "/admin/login") {
      if (hasValidSession) {
        return addAdminHeaders(NextResponse.redirect(new URL("/admin", request.url)));
      }
      return localDevBypass || hasValidKnock ? addAdminHeaders(NextResponse.next()) : denyAdminAccess(request);
    }

    if (!hasValidSession) {
      if (localDevBypass && pathname.startsWith("/admin")) {
        return addAdminHeaders(NextResponse.redirect(new URL("/admin/login", request.url)));
      }
      return denyAdminAccess(request);
    }

    return addAdminHeaders(NextResponse.next());
  }

  // NextAuth and the password routes check the origin themselves; admin was handled above and is left exactly as it was.
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth/") && isCrossSiteWrite(request)) {
    return withSecurityHeaders(NextResponse.json({ error: "Cross-site requests are not allowed." }, { status: 403 }));
  }

  const group = LIMIT_GROUPS.find((g) => g.test(pathname));
  if (group) {
    const rateLimitResult = await checkRateLimit(`middleware:${group.name}:${request.method}:${getClientIp(request)}`, {
      limit: group.limit,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });

    if (!rateLimitResult.success) {
      return withSecurityHeaders(
        NextResponse.json(
          { error: "Too many requests. Please try again shortly." },
          {
            status: 429,
            headers: { "Retry-After": String(rateLimitResult.retryAfter || 60) },
          },
        ),
      );
    }
  }

  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  // Every API route goes through here, so the cross-site check and the security headers cover all of them, including
  // ones added later. Only the groups above are rate limited.
  matcher: ["/api/:path*", "/bookmarks/:path*", "/profile/:path*", "/admin/:path*", "/analysis/:path*", "/login"],
};