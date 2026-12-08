import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDocument } from "@/lib/server/vault";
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
    const { id } = await ctx.params;
    const doc = getDocument(id);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    const db = getDb();
    const match = doc.match_id
      ? (db
          .prepare(
            "SELECT id, name, similarity, category, created_at FROM documents WHERE id = ?",
          )
          .get(doc.match_id) as Record<string, unknown> | undefined)
      : null;
    const versions = db
      .prepare(
        "SELECT id, version_no, sha256, created_at FROM document_versions WHERE doc_id = ? ORDER BY version_no DESC",
      )
      .all(id);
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
    const doc = getDocument(id);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const db = getDb();

    if (body.action === "confirm_duplicate") {
      db.prepare(
        "UPDATE documents SET status = 'active', category = ? WHERE id = ?",
      ).run("Likely Duplicate", id);
      logActivity(user.id, "confirmed_duplicate", id, doc.name, "Reviewer confirmed the duplicate flag");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "promote") {
      db.prepare(
        "UPDATE documents SET status = 'active', category = 'original', match_id = NULL, similarity = NULL WHERE id = ?",
      ).run(id);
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
      db.prepare("UPDATE documents SET name = ? WHERE id = ?").run(name, id);
      logActivity(user.id, "renamed", id, name, "Document renamed");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "restore") {
      db.prepare("UPDATE documents SET status = 'active' WHERE id = ?").run(id);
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
    const doc = getDocument(id);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    getDb()
      .prepare("UPDATE documents SET status = 'deleted' WHERE id = ?")
      .run(id);
    logActivity(user.id, "deleted", id, doc.name, `Removed on ${nowIso()}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
