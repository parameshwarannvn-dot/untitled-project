import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { listDocuments } from "@/lib/server/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const url = new URL(request.url);
    const scope = (url.searchParams.get("scope") || "all") as
      | "all"
      | "originals"
      | "duplicates"
      | "review"
      | "expiring";
    const docs = listDocuments({
      userId: user.id,
      role: user.role,
      scope,
      q: url.searchParams.get("q") || undefined,
      category: url.searchParams.get("category") || undefined,
      limit: Number(url.searchParams.get("limit") || 300),
    });
    return NextResponse.json({ documents: docs });
  } catch (e) {
    return handleError(e);
  }
}
