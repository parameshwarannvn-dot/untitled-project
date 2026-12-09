import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDb } from "@/lib/server/db";
import { getOwnedDocument } from "@/lib/server/vault";
import { diffWords } from "@/lib/analysis/text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Version history for a document group: every revision plus the diff. */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const { id } = await ctx.params;
    const owned = getOwnedDocument(id, user);
    if (!owned) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const db = getDb();
    const scopeSql = user.role === "admin" ? "" : "AND d.user_id = ?";
    const scopeArgs = user.role === "admin" ? [] : [user.id];
    const versions = db
      .prepare(
        `SELECT d.id, d.name, d.version_no, d.sha256, d.created_at, d.similarity, d.category,
                v.text, v.diff
         FROM documents d
         LEFT JOIN document_versions v ON v.doc_id = d.id AND v.version_no = d.version_no
         WHERE d.version_group = ? AND d.status != 'deleted' ${scopeSql}
         ORDER BY d.version_no ASC`,
      )
      .all(owned.version_group, ...scopeArgs) as {
        id: string;
        name: string;
        version_no: number;
        sha256: string;
        created_at: string;
        similarity: number | null;
        category: string;
        text: string | null;
        diff: string | null;
      }[];

    const url = new URL(request.url);
    const compare = url.searchParams.get("compare");
    if (compare) {
      const a = versions.find((v) => v.id === compare);
      const b = versions.find((v) => v.id === id);
      if (!a || !b) {
        return NextResponse.json({ error: "Version not found" }, { status: 404 });
      }
      const segments = diffWords(a.text || "", b.text || "");
      return NextResponse.json({ from: a, to: b, diff: segments });
    }

    return NextResponse.json({ versions });
  } catch (e) {
    return handleError(e);
  }
}
