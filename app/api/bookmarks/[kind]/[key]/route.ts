import type { NextRequest } from "next/server";
import { ApiError, readJsonBody } from "@/components/lib/bookmarks/server/http";
import { serve } from "@/components/lib/bookmarks/server/serve";
import { removeBookmark, saveBookmark } from "@/components/lib/bookmarks/server/service";
import { parseBookmark, isBookmarkKey } from "@/components/lib/bookmarks/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ kind: string; key: string }>;
}

export async function PUT(req: NextRequest, context: RouteContext) {
  const { kind, key } = await context.params;

  return serve(req, { write: true }, async (caller) => {
    const body = await readJsonBody(req, 256 * 1024);
    const result = parseBookmark(kind, key, body);
    if (!result.ok) throw new ApiError(400, result.code, result.message);

    const saved = await saveBookmark(caller.userId, result.value);
    // The browser reads `item`. (It used to get `record`, found nothing, and dropped the bookmark it had just saved.)
    return { data: { item: saved.record, created: saved.created } };
  });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const { kind, key } = await context.params;

  return serve(req, { write: true }, async (caller) => {
    if (kind !== "repo" && kind !== "issue") {
      throw new ApiError(400, "INVALID_KIND", "Unknown bookmark kind.");
    }
    if (!isBookmarkKey(key)) {
      throw new ApiError(400, "INVALID_KEY", "Invalid bookmark key.");
    }

    const removed = await removeBookmark(caller.userId, kind, key);
    return { data: { removed } };
  });
}