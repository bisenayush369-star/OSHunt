import type { NextRequest } from "next/server";
import { BOOKMARK_LIMITS } from "@/components/lib/bookmarks/config";
import { ApiError, readJsonBody } from "@/components/lib/bookmarks/server/http";
import { serve } from "@/components/lib/bookmarks/server/serve";
import { clearBookmarks, importBookmarks, listBookmarks } from "@/components/lib/bookmarks/server/service";
import { parseBookmark } from "@/components/lib/bookmarks/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const kindParam = req.nextUrl.searchParams.get("kind");
  const kind = kindParam === "repo" || kindParam === "issue" ? kindParam : undefined;

  return serve(req, {}, async (caller) => {
    const items = await listBookmarks(caller.userId, kind);
    return {
      data: {
        items,
        ownerKey: caller.ownerKey,
        limit: BOOKMARK_LIMITS.maxItemsPerUser,
      },
    };
  });
}

export async function POST(req: NextRequest) {
  return serve(req, { write: true }, async (caller) => {
    const body = await readJsonBody(req, 256 * 1024);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "INVALID_BODY", "Body must be a JSON object.");
    }

    const rawItems = (body as { items?: unknown }).items;
    if (!Array.isArray(rawItems)) {
      throw new ApiError(400, "INVALID_BODY", "`items` must be an array.");
    }

    const inputs = [];
    for (const item of rawItems) {
      if (!item || typeof item !== "object") continue;
      const kind = (item as { kind?: unknown }).kind;
      const result = parseBookmark(kind, null, item);
      if (!result.ok) throw new ApiError(400, result.code, result.message);
      inputs.push(result.value);
    }

    const result = await importBookmarks(caller.userId, inputs);
    return { data: result };
  });
}

export async function DELETE(req: NextRequest) {
  return serve(req, { write: true }, async (caller) => {
    if (req.nextUrl.searchParams.get("confirm") !== "true") {
      throw new ApiError(400, "CONFIRM_REQUIRED", "Confirm the clear operation.");
    }

    const kindParam = req.nextUrl.searchParams.get("kind");
    const kind = kindParam === "repo" || kindParam === "issue" ? kindParam : undefined;
    const removed = await clearBookmarks(caller.userId, kind);
    return { data: { removed } };
  });
}
