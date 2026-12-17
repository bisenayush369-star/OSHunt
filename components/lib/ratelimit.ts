import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

/**
 * Request limiter used by middleware and the API routes. Edge-safe: no Node-only imports here.
 * With Upstash configured the limit is shared by every instance. Without it, each instance counts on its own.
 * Sign-in, sign-up and password reset do not rely on this: they use the database-backed `throttle` in security.ts.
 */

/**
 * The visitor's address, for rate limits. Set CLIENT_IP_HEADER if your host names it differently.
 * Netlify writes x-nf-client-connection-ip itself. Failing that the LAST x-forwarded-for entry is used, because
 * earlier entries are whatever the visitor typed.
 */
export function clientIp(req: Request): string {
  const named = process.env.CLIENT_IP_HEADER?.trim().toLowerCase();
  const raw =
    (named && req.headers.get(named)) ||
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for");
  return raw?.split(",").at(-1)?.trim().slice(0, 64) || "unknown";
}

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN })
    : null;

const limiters = new Map<string, Ratelimit>();

/** One limiter per (limit, window) pair. The old single 5-per-minute limiter ignored the limit each caller asked for. */
function limiterFor(limit: number, windowMs: number): Ratelimit | null {
  if (!redis) return null;
  const key = `${limit}:${windowMs}`;
  let limiter = limiters.get(key);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, `${Math.max(1, Math.round(windowMs / 1000))} s`),
      prefix: `@oshunt/ratelimit/${key}`,
    });
    limiters.set(key, limiter);
  }
  return limiter;
}

/** Kept for existing imports: the default 5-per-minute limiter, or null when Redis is not configured. */
export const rateLimiter = limiterFor(5, 60_000);

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(identifier: string, options?: { limit?: number; windowMs?: number }) {
  const limit = options?.limit ?? 5;
  const windowMs = options?.windowMs ?? 60_000;
  const limiter = limiterFor(limit, windowMs);

  if (limiter) {
    try {
      const result = await limiter.limit(identifier);
      return {
        success: result.success,
        limit,
        remaining: result.remaining,
        reset: result.reset,
        retryAfter: result.success ? 0 : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)),
      };
    } catch {
      // Redis unreachable: count in memory instead of failing open.
    }
  }

  const now = Date.now();
  if (memoryBuckets.size > 5_000) {
    for (const [key, bucket] of memoryBuckets) if (bucket.resetAt <= now) memoryBuckets.delete(key);
  }

  const bucket = memoryBuckets.get(identifier);
  if (!bucket || bucket.resetAt <= now) {
    memoryBuckets.set(identifier, { count: 1, resetAt: now + windowMs });
    return { success: true, limit, remaining: limit - 1, reset: now + windowMs, retryAfter: 0 };
  }

  bucket.count += 1;
  return {
    success: bucket.count <= limit,
    limit,
    remaining: Math.max(0, limit - bucket.count),
    reset: bucket.resetAt,
    retryAfter: bucket.count <= limit ? 0 : Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}