import { NextResponse } from "next/server"
import { prisma } from "@/components/lib/prisma"

export const dynamic = "force-dynamic"

const CACHE_MS = 10_000
const DB_TIMEOUT_MS = 3_000

// One answer is reused for 10 seconds, so a monitor (or anyone else) calling this in a loop cannot turn it into load on the database.
let last: { at: number; ok: boolean } | null = null

async function databaseIsUp(): Promise<boolean> {
  if (last && Date.now() - last.at < CACHE_MS) return last.ok
  let timer: ReturnType<typeof setTimeout> | undefined
  let ok = false
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), DB_TIMEOUT_MS)
      }),
    ])
    ok = true
  } catch {
    ok = false
  } finally {
    clearTimeout(timer)
  }
  last = { at: Date.now(), ok }
  return ok
}

/**
 * For an uptime monitor: 200 when the app can reach its database, 503 when it cannot.
 * The answer carries no details, so there is nothing in it to learn about the setup.
 */
export async function GET() {
  const ok = await databaseIsUp()
  return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } })
}