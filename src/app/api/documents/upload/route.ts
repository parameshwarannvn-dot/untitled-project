import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { ingestDocument } from "@/lib/server/vault";
import { logActivity } from "@/lib/server/auth";
import { validateFile } from "@/lib/server/files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;

    const form = await request.formData();
    const entries = form.getAll("files").filter((f): f is File => f instanceof File);
    const single = form.get("file");
    const files = entries.length ? entries : single instanceof File ? [single] : [];
    if (!files.length) {
      return NextResponse.json({ error: "No file was uploaded" }, { status: 400 });
    }

    const rawSource = form.get("source");
    const source: "upload" | "scan" | "mobile" =
      rawSource === "scan" || rawSource === "mobile" ? rawSource : "upload";
    const results = [];
    for (const file of files) {
      const buf = Buffer.from(await file.arrayBuffer());
      const validation = validateFile(buf, file.name);
      if (!validation.ok) {
        results.push({ file: file.name, error: validation.error });
        continue;
      }
      try {
        const { doc, detection, warnings } = await ingestDocument(
          user,
          buf,
          file.name,
          validation.mime,
          source,
        );
        results.push({ file: file.name, document: doc, detection, warnings });
      } catch (e) {
        results.push({
          file: file.name,
          error: e instanceof Error ? e.message : "Could not process this file",
        });
      }
    }

    if (!results.some((r) => r.document)) {
      return NextResponse.json(
        { error: results[0]?.error || "No files could be processed", results },
        { status: 400 },
      );
    }

    logActivity(
      user.id,
      "batch_upload",
      null,
      null,
      `Uploaded ${results.filter((r) => r.document).length} file(s)`,
    );
    return NextResponse.json({ results });
  } catch (e) {
    return handleError(e);
  }
}
