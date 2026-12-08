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
    const shared = user.role === "admin" || user.role === "staff";
    const scopeSql = shared ? "" : "AND user_id = ?";
    const scopeArgs = shared ? [] : [user.id];

    const one = (sql: string) =>
      (db.prepare(sql).get(...scopeArgs) as { v: number } | undefined)?.v ?? 0;

    const total = one(`SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' ${scopeSql}`);
    const originals = one(
      `SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' AND category = 'original' ${scopeSql}`,
    );
    const duplicates = one(
      `SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' AND category IN ('Exact Duplicate','Likely Duplicate') ${scopeSql}`,
    );
    const similar = one(
      `SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' AND category = 'Similar Document' ${scopeSql}`,
    );
    const review = one(
      `SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' AND status = 'review' ${scopeSql}`,
    );
    const suspicious = one(
      `SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' AND risk_score >= 55 ${scopeSql}`);
    const storage = one(
      `SELECT COALESCE(SUM(size), 0) AS v FROM documents WHERE status != 'deleted' ${scopeSql}`,
    );
    const comparisons = one(
      `SELECT COUNT(*) AS v FROM documents WHERE status != 'deleted' AND match_id IS NOT NULL ${scopeSql}`,
    );

    const daily = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day,
                SUM(CASE WHEN category = 'original' THEN 1 ELSE 0 END) AS originals,
                SUM(CASE WHEN category IN ('Exact Duplicate','Likely Duplicate') THEN 1 ELSE 0 END) AS duplicates,
                COUNT(*) AS total
         FROM documents WHERE status != 'deleted' ${scopeSql}
         GROUP BY day ORDER BY day DESC LIMIT 14`,
      )
      .all(...scopeArgs) as { day: string; originals: number; duplicates: number; total: number }[];

    const byType = db
      .prepare(
        `SELECT COALESCE(doc_type, 'Unclassified Document') AS type, COUNT(*) AS count
         FROM documents WHERE status != 'deleted' ${scopeSql}
         GROUP BY type ORDER BY count DESC LIMIT 8`,
      )
      .all(...scopeArgs) as { type: string; count: number }[];

    const recent = db
      .prepare(
        `SELECT id, name, category, doc_type, similarity, created_at, size, risk_score
         FROM documents WHERE status != 'deleted' ${scopeSql}
         ORDER BY created_at DESC LIMIT 8`,
      )
      .all(...scopeArgs);

    return NextResponse.json({
      total,
      originals,
      duplicates,
      similar,
      review,
      suspicious,
      storage,
      comparisons,
      daily: daily.reverse(),
      byType,
      recent,
    });
  } catch (e) {
    return handleError(e);
  }
}
