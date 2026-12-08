import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDocument } from "@/lib/server/vault";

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
    return NextResponse.json({
      id: doc.id,
      name: doc.name,
      text: doc.text || "",
      text_source: doc.text_source,
      fields: doc.fields ? JSON.parse(doc.fields) : null,
      breakdown: doc.breakdown ? JSON.parse(doc.breakdown) : null,
      risk_report: doc.risk_report ? JSON.parse(doc.risk_report) : null,
    });
  } catch (e) {
    return handleError(e);
  }
}
