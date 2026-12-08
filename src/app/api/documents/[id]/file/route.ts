import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDocument } from "@/lib/server/vault";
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
    const doc = getDocument(id);
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    if (!fs.existsSync(doc.storage_path)) {
      return NextResponse.json({ error: "File is missing from storage" }, { status: 410 });
    }
    const url = new URL(request.url);
    const download = url.searchParams.get("download") === "1";
    const data = fs.readFileSync(doc.storage_path);
    logActivity(
      user.id,
      download ? "downloaded" : "previewed",
      doc.id,
      doc.name,
      download ? "Downloaded to device" : "Opened in preview",
    );
    return new NextResponse(data, {
      headers: {
        "Content-Type": doc.mime,
        "Content-Length": String(data.length),
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${encodeURIComponent(doc.name)}"`,
        "Cache-Control": "private, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
