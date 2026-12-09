import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getOwnedDocument } from "@/lib/server/vault";
import { getDb, nowIso } from "@/lib/server/db";
import { logActivity } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const { id } = await ctx.params;
    const doc = getOwnedDocument(id, user);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    const db = getDb();

    // Only expose the matched document when the caller is allowed to see it.
    let match: Record<string, unknown> | null = null;
    if (doc.match_id) {
      const candidate = getOwnedDocument(doc.match_id, user);
      if (candidate) {
        match = {
          id: candidate.id,
          name: candidate.name,
          similarity: candidate.similarity,
          category: candidate.category,
          created_at: candidate.created_at,
        };
      }
    }

    const versionScope = user.role === "admin" ? "" : "AND d.user_id = ?";
    const versionArgs = user.role === "admin" ? [id] : [id, user.id];
    const versions = db
      .prepare(
        `SELECT v.id, v.version_no, v.sha256, v.created_at
         FROM document_versions v
         JOIN documents d ON d.id = v.doc_id
         WHERE v.doc_id = ? ${versionScope}
         ORDER BY v.version_no DESC`,
      )
      .all(...versionArgs);
    return NextResponse.json({ document: doc, match, versions });
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const { id } = await ctx.params;
    const doc = getOwnedDocument(id, user);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const db = getDb();

    if (body.action === "confirm_duplicate") {
      if (doc.category !== "Exact Duplicate" && doc.category !== "Likely Duplicate") {
        return NextResponse.json(
          { error: "Only a duplicate flag can be confirmed" },
          { status: 400 },
        );
      }
      db.prepare(
        "UPDATE documents SET status = 'active', category = ? WHERE id = ? AND user_id = ?",
      ).run("Likely Duplicate", id, doc.user_id);
      logActivity(user.id, "confirmed_duplicate", id, doc.name, "Reviewer confirmed the duplicate flag");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "promote") {
      db.prepare(
        "UPDATE documents SET status = 'active', category = 'original', match_id = NULL, similarity = NULL WHERE id = ? AND user_id = ?",
      ).run(id, doc.user_id);
      logActivity(
        user.id,
        "promoted",
        id,
        doc.name,
        "Moved from duplicates to originals after manual review",
      );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "rename" && typeof body.name === "string" && body.name.trim()) {
      const name = body.name.trim().slice(0, 200);
      db.prepare("UPDATE documents SET name = ? WHERE id = ? AND user_id = ?").run(
        name,
        id,
        doc.user_id,
      );
      logActivity(user.id, "renamed", id, name, "Document renamed");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "restore") {
      db.prepare("UPDATE documents SET status = 'active' WHERE id = ? AND user_id = ?").run(
        id,
        doc.user_id,
      );
      logActivity(user.id, "restored", id, doc.name, "Document restored");
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const { id } = await ctx.params;
    const doc = getOwnedDocument(id, user);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    getDb()
      .prepare("UPDATE documents SET status = 'deleted' WHERE id = ? AND user_id = ?")
      .run(id, doc.user_id);
    logActivity(user.id, "deleted", id, doc.name, `Removed on ${nowIso()}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
