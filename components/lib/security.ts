import { createHash, randomBytes, randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/components/lib/prisma"

/**
 * Server-side security helpers shared by the auth routes. Node runtime only (it uses Prisma and node:crypto);
 * middleware must keep importing `ratelimit.ts`, which is edge-safe.
 */

/** The session-signing secret. Production refuses to start without one: a constant fallback lets anyone forge a login. */
export function getAuthSecret(): string {
  const fromEnv = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (fromEnv) return fromEnv
  const building = process.env.NEXT_PHASE === "phase-production-build"
  if (process.env.NODE_ENV === "production" && !building) {
    throw new Error("AUTH_SECRET is not set. Add it to your host's environment (openssl rand -base64 32).")
  }
  // Development and `next build` only: random per process, never a value that sits in the repo.
  const g = globalThis as { __oshuntDevSecret?: string }
  return (g.__oshuntDevSecret ??= randomBytes(32).toString("hex"))
}

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly headers: Record<string, string> = {},
  ) {
    super(message)
  }
}

export { clientIp } from "@/components/lib/ratelimit"

/** True unless the browser says the request came from another site. Requests with no browser headers (curl, servers) pass. */
export function isSameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site")
  if (site && site !== "same-origin" && site !== "none") return false
  const origin = req.headers.get("origin")
  if (!origin) return true
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim()
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** Reads a JSON object body, giving up as soon as it passes `maxBytes` even when the body is chunked. */
export async function readJson(req: Request, maxBytes = 16 * 1024): Promise<Record<string, unknown>> {
  const type = req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()
  if (type !== "application/json") throw new HttpError(415, "Send the request as JSON.")
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) throw new HttpError(413, "Request is too large.")

  const reader = req.body?.getReader()
  let text = ""
  if (reader) {
    const decoder = new TextDecoder()
    let received = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.byteLength
      if (received > maxBytes) {
        await reader.cancel()
        throw new HttpError(413, "Request is too large.")
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
  }

  try {
    const data: unknown = JSON.parse(text)
    if (data && typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>
  } catch {
    // falls through to the 400 below
  }
  throw new HttpError(400, "Invalid request.")
}

// ── Throttling ───────────────────────────────────────────────────────────────

const memory = new Map<string, number[]>()

function memoryThrottle(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const hits = (memory.get(key) ?? []).filter((t) => now - t < windowMs)
  if (hits.length >= limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000)) }
  }
  hits.push(now)
  memory.set(key, hits)
  if (memory.size > 5_000) {
    for (const [k, v] of memory) if (!v.some((t) => now - t < windowMs)) memory.delete(k)
  }
  return { ok: true, retryAfter: 0 }
}

/**
 * A sliding-window limit kept in the database, so it holds across serverless instances with no Redis.
 * Each attempt is one VerificationToken row that expires on its own. A row is written, then the rows are counted;
 * rows commit one at a time, so no more than `limit` concurrent callers can ever see a count within the limit.
 * Used for the endpoints an attacker would hammer (sign-in, sign-up, password reset). Everything else uses ratelimit.ts.
 */
export async function throttle(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> {
  const identifier = `throttle:${key}`.slice(0, 190)
  const now = new Date()

  const wait = async () => {
    const oldest = await prisma.verificationToken.findFirst({
      where: { identifier },
      orderBy: { expires: "asc" },
      select: { expires: true },
    })
    return Math.max(1, Math.ceil(((oldest?.expires.getTime() ?? now.getTime() + windowMs) - Date.now()) / 1000))
  }

  try {
    await prisma.verificationToken.deleteMany({ where: { identifier, expires: { lt: now } } })
    if ((await prisma.verificationToken.count({ where: { identifier } })) >= limit) return { ok: false, retryAfter: await wait() }
    await prisma.verificationToken.create({
      data: { identifier, token: randomUUID(), expires: new Date(now.getTime() + windowMs) },
    })
    if ((await prisma.verificationToken.count({ where: { identifier } })) > limit) return { ok: false, retryAfter: await wait() }
    return { ok: true, retryAfter: 0 }
  } catch (error) {
    // Never fail open: with the database unreachable, fall back to this instance's memory.
    console.error("[security] throttle store unavailable, using memory:", error instanceof Error ? error.message : error)
    return memoryThrottle(identifier, limit, windowMs)
  }
}

/** Runs several limits at once and reports the first one that is exceeded. */
export async function throttleAll(checks: Array<[key: string, limit: number, windowMs: number]>) {
  const results = await Promise.all(checks.map(([key, limit, windowMs]) => throttle(key, limit, windowMs)))
  return results.find((r) => !r.ok) ?? { ok: true, retryAfter: 0 }
}

// ── Sign-out everywhere ──────────────────────────────────────────────────────

/**
 * Sessions are signed cookies, so the server cannot delete one. Instead a marker row says "every session that began
 * before this moment is void", and auth() compares it with the moment the session began (the `loginAt` claim).
 * Used after a password reset, and when a provider proves an email that had an unverified password. A stolen or
 * pre-planted session then stops working at once instead of living out its 14 days.
 */
const REVOKE_PREFIX = "revoke:"
/** One day longer than the 14-day session, so the marker outlives every session it has to void. */
const REVOKE_KEPT_MS = 15 * 24 * 60 * 60_000
const REVOKE_CACHE_MS = 15_000

const revokeId = (userId: string) => `${REVOKE_PREFIX}${userId}`.slice(0, 190)
const revokeCache = new Map<string, { at: number; value: number }>()

export async function revokeSessions(userId: string): Promise<void> {
  const identifier = revokeId(userId)
  const at = Date.now()
  await prisma.verificationToken.create({ data: { identifier, token: `${at}-${randomUUID()}`, expires: new Date(at + REVOKE_KEPT_MS) } })
  // Rows older than the newest one are of no use; clearing them keeps the table small.
  await prisma.verificationToken.deleteMany({ where: { identifier, expires: { lt: new Date(at + REVOKE_KEPT_MS) } } }).catch(() => undefined)
  revokeCache.delete(userId)
}

/** The moment of the latest revocation for this user in ms since 1970, or 0. Cached for a few seconds per server instance. */
export async function sessionsRevokedAt(userId: string): Promise<number> {
  const now = Date.now()
  const hit = revokeCache.get(userId)
  if (hit && now - hit.at < REVOKE_CACHE_MS) return hit.value

  const row = await prisma.verificationToken.findFirst({
    where: { identifier: revokeId(userId), expires: { gt: new Date(now) } },
    orderBy: { expires: "desc" },
    select: { token: true },
  })
  const value = row ? Number.parseInt(row.token, 10) || 0 : 0

  if (revokeCache.size > 5_000) {
    for (const [k, v] of revokeCache) if (now - v.at >= REVOKE_CACHE_MS) revokeCache.delete(k)
  }
  revokeCache.set(userId, { at: now, value })
  return value
}

/** A session that began before the revocation is void. One with no start time was made before this existed, so it counts as older. */
export function isSessionRevoked(startedAt: number | undefined, revokedAt: number): boolean {
  if (!revokedAt) return false
  return typeof startedAt !== "number" || startedAt < revokedAt
}

// ── Passwords ────────────────────────────────────────────────────────────────

/**
 * What a stranger tries first. An entry is matched whole and also with the digits and symbols at the end of the password
 * removed, so "Password123!" and "welcome@2025" are caught by "password" and "welcome". Nothing under 8 characters gets this
 * far: the routes turn those away on length.
 */
const COMMON_PASSWORDS = new Set([
  "password", "passw0rd", "p@ssw0rd", "p@ssword", "pa$$word", "pa$$w0rd", "pass", "mypassword", "mypass",
  "qwerty", "qwertyui", "qwertyuiop", "asdfgh", "asdfghjk", "asdfghjkl", "zxcvbn", "zxcvbnm", "qazwsx", "qazwsxedc",
  "1q2w3e4r", "1q2w3e4r5t", "q1w2e3r4", "1qaz2wsx", "zaq12wsx", "123qweasd", "123qwe",
  "letmein", "welcome", "iloveyou", "admin", "administrator", "login", "master", "hello", "monkey", "dragon", "shadow", "freedom",
  "football", "baseball", "cricket", "superman", "batman", "starwars", "pokemon", "sunshine", "princess", "whatever", "secret",
  "trustno", "changeme", "default", "guest", "test", "testing", "user", "root", "computer", "internet",
  "abcdef", "abcdefgh", "india", "oshunt", "huntissues", "github", "google",
])

const WEAK_PASSWORD = "That password is too easy to guess. Use a longer one, or a few unrelated words."
const OWN_DETAILS = "Do not build your password from your name or email."

/** One character repeated, or each one a step from the last: "aaaaaaaa", "12345678", "87654321", "abcdefgh". */
function isRun(text: string): boolean {
  if (text.length < 2) return false
  const step = text.charCodeAt(1) - text.charCodeAt(0)
  if (step < -1 || step > 1) return false
  for (let i = 2; i < text.length; i++) if (text.charCodeAt(i) - text.charCodeAt(i - 1) !== step) return false
  return true
}

/** Lower case with everything but a-z and 0-9 removed, so "Ayush.Dev" and "ayush_dev!" compare equal. */
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "")

/**
 * The server's password rule, on top of the length check each route already makes (8 to 128). It turns away what is guessed first:
 * common passwords, runs like 12345678, short all-digit ones, and anything built from the person's own email or name.
 * It does not ask for capitals, digits or symbols. Length and a blocklist stop more than those rules do, and a long passphrase or a
 * password manager's output must always be accepted. (The sign-up form asks for more than this; that is its own choice.)
 * Returns the message to show, or null when the password is fine.
 */
export function passwordProblem(password: string, who: { email?: string; name?: string } = {}): string | null {
  const lower = password.toLowerCase()
  if (who.email && lower === who.email.trim().toLowerCase()) return OWN_DETAILS
  if (COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(lower.replace(/[^a-z]+$/, ""))) return WEAK_PASSWORD
  if (isRun(password) || (/^\d+$/.test(password) && password.length < 12)) return WEAK_PASSWORD

  // Their own name or email plus a year or a symbol is the first thing tried against one account. A long passphrase that happens
  // to contain a short name is fine, so this applies below 16 characters only.
  if (password.length < 16) {
    const flat = squash(password)
    const own = [squash((who.email ?? "").split("@")[0]), squash(who.name ?? ""), ...(who.name ?? "").split(/\s+/).map(squash)]
    const ownPartsPattern = own.filter((part) => part.length >= 4).join("|")
    if (ownPartsPattern && new RegExp(ownPartsPattern).test(flat)) return OWN_DETAILS
  }
  return null
}

// ── Reset codes ──────────────────────────────────────────────────────────────

/** Reset codes are stored hashed and bound to the email, so a copy of the table is no use to anyone. */
export function hashResetCode(email: string, code: string): string {
  return createHash("sha256").update(`${email}\0${code}\0${getAuthSecret()}`).digest("hex")
}

/** The JSON response for an error: always no-store, and a 429 carries Retry-After. */
export function fail(message: string, status: number, headers: Record<string, string> = {}) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...headers } })
}

export function tooMany(retryAfter: number, message = "Too many attempts. Try again later.") {
  return fail(message, 429, { "Retry-After": String(Math.max(1, retryAfter)) })
}