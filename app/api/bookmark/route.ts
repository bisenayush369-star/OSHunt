import { auth } from "@/components/lib/auth"
import { normalizeBookmarkUrl } from "@/components/lib/bookmark"
import { BOOKMARK_LIMITS } from "@/components/lib/bookmarks/config"
import { prisma } from "@/components/lib/prisma"
import { fail, isSameOrigin } from "@/components/lib/security"
import { NextRequest, NextResponse } from "next/server"

/**
 * The old single-bookmark endpoint. The new list lives in /api/bookmarks; this one is still read once by the Bookmarks
 * page ("Import your old list"), so it stays, but it now checks what it is given:
 *  - nothing is logged (it used to print the signed-in user's id and every request body),
 *  - title, repo and URL must be text of a sane length, and the URL must be an http(s) address (a "javascript:" link
 *    used to pass the normaliser),
 *  - one person can keep at most as many bookmarks as the new list allows,
 *  - writes must come from this site.
 */

const MAX_BODY = 16 * 1024
const MAX_TEXT = 300
const MAX_DELETE = 100
const MAX_LIST = 1000

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : ""

/** An http(s) address that fits, or "". normalizeBookmarkUrl alone would let "javascript:..." through. */
function cleanUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > BOOKMARK_LIMITS.maxUrlLength) return ""
  const url = normalizeBookmarkUrl(value)
  return url.length <= BOOKMARK_LIMITS.maxUrlLength && /^https?:\/\/\S+$/i.test(url) ? url : ""
}

async function readBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return null
  const raw = await req.text().catch(() => "")
  if (!raw || raw.length > MAX_BODY) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } })

  const bookmarks = await prisma.bookmark.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: MAX_LIST,
  })
  return NextResponse.json(bookmarks, { headers: { "Cache-Control": "private, no-store" } })
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail("Invalid request.", 403)

  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const userId = session.user.id

  const body = await readBody(req)
  if (!body) return fail("Send a JSON body of 16 KB or less.", 400)

  const title = text(body.title, MAX_TEXT)
  const repoName = text(body.repoName, MAX_TEXT)
  const type = body.type

  if (!body.url || !title || !repoName || !type) {
    return NextResponse.json({ error: "Missing required fields: url, title, repoName, type" }, { status: 400 })
  }
  if (type !== "issue" && type !== "repo") {
    return NextResponse.json({ error: "type must be 'issue' or 'repo'" }, { status: 400 })
  }

  const normalizedUrl = cleanUrl(body.url)
  if (!normalizedUrl) {
    return NextResponse.json({ error: "Invalid bookmark url" }, { status: 400 })
  }

  const existing = await prisma.bookmark.findMany({ where: { userId }, select: { id: true, url: true } })
  const canonicalMatch = existing.find((bookmark) => normalizeBookmarkUrl(bookmark.url) === normalizedUrl)

  if (canonicalMatch) {
    const bookmark = await prisma.bookmark.update({
      where: { id: canonicalMatch.id },
      data: { url: normalizedUrl, title, repoName, type },
    })
    return NextResponse.json(bookmark)
  }

  if (existing.length >= BOOKMARK_LIMITS.maxItemsPerUser) {
    return fail(`You can keep up to ${BOOKMARK_LIMITS.maxItemsPerUser} bookmarks. Remove one first.`, 409)
  }

  // Explicit field mapping: the client body is never spread into `create`, so a client-supplied `userId` cannot
  // create bookmarks under another account.
  const bookmark = await prisma.bookmark.upsert({
    where: { userId_url: { userId, url: normalizedUrl } },
    create: { userId, url: normalizedUrl, title, repoName, type },
    update: {},
  })
  return NextResponse.json(bookmark)
}

export async function DELETE(req: NextRequest) {
  if (!isSameOrigin(req)) return fail("Invalid request.", 403)

  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const body = await readBody(req)
  const candidates: unknown[] = Array.isArray(body?.urls) ? body.urls.slice(0, MAX_DELETE) : typeof body?.url === "string" ? [body.url] : []
  // Old rows are matched by the same normaliser they were saved with, so none of them gets stuck.
  const normalizedUrls = [
    ...new Set(
      candidates
        .filter((u): u is string => typeof u === "string" && u.length <= BOOKMARK_LIMITS.maxUrlLength)
        .map((u) => normalizeBookmarkUrl(u))
        .filter(Boolean),
    ),
  ]

  if (normalizedUrls.length === 0) {
    return NextResponse.json({ error: "Provide a url or urls[] to delete" }, { status: 400 })
  }

  const mine = await prisma.bookmark.findMany({
    where: { userId: session.user.id },
    select: { id: true, url: true },
  })

  const normalizedUrlSet = new Set(normalizedUrls)
  const matchingIds = mine.filter((bookmark) => normalizedUrlSet.has(normalizeBookmarkUrl(bookmark.url))).map((bookmark) => bookmark.id)

  const result = await prisma.bookmark.deleteMany({
    where: { userId: session.user.id, id: { in: matchingIds } },
  })

  return NextResponse.json({ success: true, deletedCount: result.count })
}