import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { elaAnalysis } from "@/lib/analysis/hash";
import { assessRisk } from "@/lib/analysis/detect";
import { extractFields } from "@/lib/analysis/fields";
import { extractText, isImage, isPdf, pdfFonts, pdfPageImages } from "@/lib/analysis/extract";
import { perceptualHash } from "@/lib/analysis/hash";
import { validateFile } from "@/lib/server/files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Verification centre. Accepts a file, analyses it for signs of manipulation
 * and returns a risk score with explanations. The file is analysed but not
 * stored unless the caller separately uploads it.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Attach a document to verify" }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const validation = validateFile(buf, file.name || "document.pdf");
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const ext = validation.ext;
    const mime = validation.mime;

    const extraction = await extractText(buf, mime, ext);
    const fields = extractFields(extraction.text, file.name);

    let elaScore = 0;
    let elaRegion: { x: number; y: number; w: number; h: number } | null = null;
    let dimensions: { width: number; height: number } | null = null;
    let phash: string | null = null;

    if (isImage(mime, ext)) {
      const ela = await elaAnalysis(buf);
      elaScore = ela.score;
      elaRegion = ela.region;
      phash = await perceptualHash(buf);
      const sharp = (await import("sharp")).default;
      const meta = await sharp(buf).metadata();
      if (meta.width && meta.height) dimensions = { width: meta.width, height: meta.height };
    } else if (isPdf(buf, mime)) {
      const pages = await pdfPageImages(buf, 1, 1.2);
      if (pages.length) {
        const ela = await elaAnalysis(pages[0]);
        elaScore = ela.score;
        elaRegion = ela.region;
        phash = await perceptualHash(pages[0]);
      }
    }

    const fonts = isPdf(buf, mime) ? await pdfFonts(buf) : [];
    const report = assessRisk({
      elaScore,
      elaRegion,
      fonts,
      duplicateOf: null,
      diff: null,
      textLength: extraction.text.length,
      imageSize: dimensions,
    });

    return NextResponse.json({
      name: file.name,
      report,
      fields,
      phash,
      text_sample: extraction.text.slice(0, 1500),
      text_source: extraction.source,
      warnings: extraction.warnings,
    });
  } catch (e) {
    return handleError(e);
  }
}
