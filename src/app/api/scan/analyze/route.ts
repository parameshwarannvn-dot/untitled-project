import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDb } from "@/lib/server/db";
import { extractText, isImage, isPdf, pdfPageImages } from "@/lib/analysis/extract";
import { perceptualHash, sha256 } from "@/lib/analysis/hash";
import { detectDuplicate } from "@/lib/analysis/detect";
import { extractFields } from "@/lib/analysis/fields";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Scanner analysis: extracts text with OCR, recognises the document type and
 * key fields, then compares the scan against every stored document WITHOUT
 * saving it. Used by the web scanner and the mobile app for a preview check.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Attach a scan to analyse" }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = (file.name.split(".").pop() || "png").toLowerCase();

    const extraction = await extractText(buf, file.type, ext);
    const fields = extractFields(extraction.text, file.name);
    const digest = sha256(buf);

    let phash: string | null = null;
    if (isImage(file.type, ext)) {
      phash = await perceptualHash(buf);
    } else if (isPdf(buf, file.type)) {
      const pages = await pdfPageImages(buf, 1, 1.2);
      if (pages.length) phash = await perceptualHash(pages[0]);
    }

    const db = getDb();
    const candidates = db
      .prepare(
        `SELECT id, name, sha256, phash, text, doc_type, created_at
         FROM documents WHERE status != 'deleted'`,
      )
      .all() as {
      id: string;
      name: string;
      sha256: string;
      phash: string | null;
      text: string | null;
      doc_type: string | null;
      created_at: string;
    }[];

    const detection = detectDuplicate({ sha256: digest, phash, text: extraction.text }, candidates);

    return NextResponse.json({
      text: extraction.text,
      text_source: extraction.source,
      fields,
      detection,
      warnings: extraction.warnings,
    });
  } catch (e) {
    return handleError(e);
  }
}
