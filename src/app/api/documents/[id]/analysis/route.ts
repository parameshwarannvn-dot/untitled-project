import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getOwnedDocument } from "@/lib/server/vault";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeParse(value: string | null): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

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
    return NextResponse.json({
      id: doc.id,
      name: doc.name,
      text: doc.text || "",
      text_source: doc.text_source,
      fields: safeParse(doc.fields),
      breakdown: safeParse(doc.breakdown),
      risk_report: safeParse(doc.risk_report),
    });
  } catch (e) {
    return handleError(e);
  }
}
