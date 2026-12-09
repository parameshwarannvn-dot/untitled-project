import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getOwnedDocument } from "@/lib/server/vault";
import { logActivity } from "@/lib/server/auth";
import { mimeForExt } from "@/lib/server/files";
import { VAULT_DIR } from "@/lib/server/db";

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

    // Defence in depth: never serve a path outside the vault directory even if
    // the stored path were tampered with.
    const vaultRoot = path.resolve(VAULT_DIR) + path.sep;
    const resolved = path.resolve(doc.storage_path);
    if (!resolved.startsWith(vaultRoot)) {
      return NextResponse.json({ error: "File is missing from storage" }, { status: 410 });
    }
    if (!fs.existsSync(resolved)) {
      return NextResponse.json({ error: "File is missing from storage" }, { status: 410 });
    }

    const url = new URL(request.url);
    const download = url.searchParams.get("download") === "1";
    const data = fs.readFileSync(resolved);
    const contentType = mimeForExt(doc.ext);
    logActivity(
      user.id,
      download ? "downloaded" : "previewed",
      doc.id,
      doc.name,
      download ? "Downloaded to device" : "Opened in preview",
    );
    return new NextResponse(data, {
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(data.length),
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${encodeURIComponent(doc.name)}"`,
        "Cache-Control": "private, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
