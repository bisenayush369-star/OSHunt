import { auth } from "@/components/lib/auth";

// The session carries who is signed in, so no cache (browser, CDN or proxy) may keep it.
const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "private, no-store, max-age=0",
  vary: "Cookie",
};

export async function GET() {
  try {
    const session = await auth();
    return new Response(JSON.stringify(session ?? null), { status: 200, headers: HEADERS });
  } catch (err) {
    console.error("[auth/session] Session lookup failed; returning unauthenticated session.", err);
    return new Response(JSON.stringify(null), { status: 200, headers: HEADERS });
  }
}