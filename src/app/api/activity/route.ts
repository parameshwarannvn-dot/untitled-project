import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDb } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const db = getDb();
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") || 100), 500);
    const shared = user.role === "admin" || user.role === "staff";
    const scopeSql = shared ? "" : "AND user_id = ?";
    const scopeArgs = shared ? [] : [user.id];

    const events = db
      .prepare(
        `SELECT id, action, doc_id, doc_name, detail, created_at
         FROM activity WHERE 1=1 ${scopeSql}
         ORDER BY created_at DESC LIMIT ${limit}`,
      )
      .all(...scopeArgs);

    return NextResponse.json({ events });
  } catch (e) {
    return handleError(e);
  }
}
