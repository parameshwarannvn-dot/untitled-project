import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDb } from "@/lib/server/db";
import { daysUntil, expiryBucket } from "@/lib/analysis/fields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const db = getDb();
    const shared = user.role === "admin";
    const scopeSql = shared ? "" : "AND d.user_id = ?";
    const scopeArgs = shared ? [] : [user.id];

    const docs = db
      .prepare(
        `SELECT d.id, d.name, d.doc_type, d.expiry_date, d.category, d.created_at
         FROM documents d
         WHERE d.status != 'deleted' AND d.expiry_date IS NOT NULL ${scopeSql}
         ORDER BY d.expiry_date ASC`,
      )
      .all(...scopeArgs) as {
      id: string;
      name: string;
      doc_type: string | null;
      expiry_date: string;
      category: string;
      created_at: string;
    }[];

    const upcoming = docs
      .map((d) => ({
        ...d,
        daysLeft: daysUntil(d.expiry_date),
        bucket: expiryBucket(d.expiry_date),
      }))
      .filter((d) => d.daysLeft !== null && (d.daysLeft as number) <= 120)
      .sort((a, b) => (a.daysLeft as number) - (b.daysLeft as number));

    const alerts = db
      .prepare(
        `SELECT id, doc_id, kind, message, due_date, read, created_at
         FROM alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
      )
      .all(user.id);

    const within = (max: number) =>
      upcoming.filter((d) => (d.daysLeft as number) >= 0 && (d.daysLeft as number) <= max);

    return NextResponse.json({
      upcoming,
      expired: upcoming.filter((d) => (d.daysLeft as number) < 0),
      buckets: {
        expired: upcoming.filter((d) => (d.daysLeft as number) < 0).length,
        d7: within(7).length,
        d30: within(30).length,
        d90: within(90).length,
      },
      alerts,
    });
  } catch (e) {
    return handleError(e);
  }
}
