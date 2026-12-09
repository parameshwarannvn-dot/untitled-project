import fs from "node:fs/promises";
import path from "node:path";
import { VAULT_DIR, getDb, nowIso, uid } from "./db";
import { sha256, perceptualHash, elaAnalysis } from "@/lib/analysis/hash";
import {
  extractText,
  isPdf,
  isImage,
  pdfFonts,
  pdfPageImages,
} from "@/lib/analysis/extract";
import { detectDuplicate, assessRisk, type DetectionOutcome } from "@/lib/analysis/detect";
import { extractFields } from "@/lib/analysis/fields";
import { diffWords } from "@/lib/analysis/text";
import type { User } from "./auth";
import { logActivity } from "./auth";

export interface DocumentRow {
  id: string;
  user_id: string;
  name: string;
  ext: string;
  mime: string;
  size: number;
  sha256: string;
  phash: string | null;
  text: string | null;
  text_source: string | null;
  doc_type: string | null;
  category: string;
  status: string;
  match_id: string | null;
  similarity: number | null;
  reason: string | null;
  breakdown: string | null;
  fields: string | null;
  expiry_date: string | null;
  risk_score: number | null;
  risk_report: string | null;
  version_group: string;
  version_no: number;
  storage_path: string;
  source: string;
  created_at: string;
}

export interface IngestResult {
  doc: DocumentRow;
  detection: DetectionOutcome;
  warnings: string[];
}

async function imageDimensions(buf: Buffer): Promise<{ width: number; height: number } | null> {
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(buf).metadata();
    if (!meta.width || !meta.height) return null;
    return { width: meta.width, height: meta.height };
  } catch {
    return null;
  }
}

/** Analyses a file and stores it in the vault with full duplicate detection. */
export async function ingestDocument(
  user: User,
  buf: Buffer,
  filename: string,
  mime: string,
  source: "upload" | "scan" | "mobile" = "upload",
  forcedCategory?: string,
): Promise<IngestResult> {
  const db = getDb();
  const ext = (filename.split(".").pop() || "bin").toLowerCase();
  const digest = sha256(buf);
  const warnings: string[] = [];

  const extraction = await extractText(buf, mime, ext);
  warnings.push(...extraction.warnings);

  // Perceptual hash works on the rendered first page (PDF) or the image itself.
  let phash: string | null = null;
  if (isPdf(buf, mime)) {
    try {
      const pages = await pdfPageImages(buf, 1, 1.2);
      if (pages.length) phash = await perceptualHash(pages[0]);
    } catch (e) {
      warnings.push(`Perceptual hash skipped: ${(e as Error).message}`);
    }
  } else if (isImage(mime, ext)) {
    phash = await perceptualHash(buf);
  }

  // Comparison against the documents this user is allowed to see. Regular
  // users are compared only against their own files so another person's
  // private document names and text never leak through a match. Admins may
  // compare against the whole vault for oversight.
  const candidateWhere =
    user.role === "admin"
      ? "status != 'deleted'"
      : "status != 'deleted' AND user_id = ?";
  const candidateArgs = user.role === "admin" ? [] : [user.id];
  const candidates = db
    .prepare(
      `SELECT id, name, sha256, phash, text, doc_type, created_at
       FROM documents WHERE ${candidateWhere}`,
    )
    .all(...candidateArgs) as {
      id: string;
      name: string;
      sha256: string;
      phash: string | null;
      text: string | null;
      doc_type: string | null;
      created_at: string;
    }[];

  const detection = detectDuplicate(
    { sha256: digest, phash, text: extraction.text },
    candidates,
  );

  const fields = extractFields(extraction.text, filename);

  // ELA / edit-region analysis for images and rendered pages.
  let elaScore = 0;
  let elaRegion: { x: number; y: number; w: number; h: number } | null = null;
  let dimensions = await imageDimensions(buf);
  if (isImage(mime, ext)) {
    const ela = await elaAnalysis(buf);
    elaScore = ela.score;
    elaRegion = ela.region;
  } else if (isPdf(buf, mime)) {
    try {
      const pages = await pdfPageImages(buf, 1, 1.2);
      if (pages.length) {
        const ela = await elaAnalysis(pages[0]);
        elaScore = ela.score;
        elaRegion = ela.region;
      }
    } catch {
      /* non fatal */
    }
  }

  const fonts = isPdf(buf, mime) ? await pdfFonts(buf) : [];

  const matchedDoc = detection.matchId
    ? (db
        .prepare("SELECT id, name, text, similarity FROM documents WHERE id = ?")
        .get(detection.matchId) as
        | { id: string; name: string; text: string | null; similarity: number | null }
        | undefined)
    : undefined;

  let diff = detection.versionDiff;
  if (!diff && matchedDoc?.text && extraction.text) {
    const d = diffWords(matchedDoc.text, extraction.text);
    if (d.some((x) => x.type !== "same")) diff = d;
  }

  const risk = assessRisk({
    elaScore,
    elaRegion,
    fonts,
    duplicateOf: matchedDoc
      ? { name: matchedDoc.name, similarity: detection.similarity }
      : null,
    diff,
    textLength: extraction.text.length,
    imageSize: dimensions,
  });

  const id = uid("doc_");
  const storedName = `${id}.${ext || "bin"}`;
  await fs.mkdir(VAULT_DIR, { recursive: true });
  const storagePath = path.join(VAULT_DIR, storedName);
  await fs.writeFile(storagePath, buf);

  // Version grouping: when a document is judged to be an updated copy of an
  // existing file, it joins that file's version group.
  let versionGroup = id;
  let versionNo = 1;
  if (detection.isVersionCandidate && matchedDoc) {
    const prior = db
      .prepare("SELECT version_group, version_no FROM documents WHERE id = ?")
      .get(matchedDoc.id) as { version_group: string; version_no: number } | undefined;
    if (prior) {
      versionGroup = prior.version_group;
      const maxRow = db
        .prepare(
          "SELECT MAX(version_no) AS m FROM documents WHERE version_group = ? AND status != 'deleted'",
        )
        .get(versionGroup) as { m: number | null };
      versionNo = (maxRow.m || 0) + 1;
    }
  }

  // "No Match Found" is a detection outcome, not a storage category: a file
  // with no duplicate becomes an original. (Previously it was stored verbatim
  // as "No Match Found", which hid every new upload from the Originals view.)
  const detected = forcedCategory || detection.category;
  const category = detected === "No Match Found" ? "original" : detected;
  const isDuplicate =
    category === "Exact Duplicate" ||
    category === "Likely Duplicate" ||
    category === "Requires Manual Review";

  const row: DocumentRow = {
    id,
    user_id: user.id,
    name: filename,
    ext,
    mime: mime || "application/octet-stream",
    size: buf.length,
    sha256: digest,
    phash,
    text: extraction.text || null,
    text_source: extraction.source,
    doc_type: fields.docType,
    category,
    status: isDuplicate ? "review" : "active",
    match_id: detection.matchId,
    similarity: detection.similarity,
    reason: detection.reason,
    breakdown: detection.breakdown ? JSON.stringify(detection.breakdown) : null,
    fields: JSON.stringify(fields),
    expiry_date: fields.expiryDate,
    risk_score: risk.riskScore,
    risk_report: JSON.stringify(risk),
    version_group: versionGroup,
    version_no: versionNo,
    storage_path: storagePath,
    source,
    created_at: nowIso(),
  };

  db.prepare(
    `INSERT INTO documents (
      id, user_id, name, ext, mime, size, sha256, phash, text, text_source,
      doc_type, category, status, match_id, similarity, reason, breakdown,
      fields, expiry_date, risk_score, risk_report, version_group, version_no,
      storage_path, source, created_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )`,
  ).run(
    row.id,
    row.user_id,
    row.name,
    row.ext,
    row.mime,
    row.size,
    row.sha256,
    row.phash,
    row.text,
    row.text_source,
    row.doc_type,
    row.category,
    row.status,
    row.match_id,
    row.similarity,
    row.reason,
    row.breakdown,
    row.fields,
    row.expiry_date,
    row.risk_score,
    row.risk_report,
    row.version_group,
    row.version_no,
    row.storage_path,
    row.source,
    row.created_at,
  );

  db.prepare(
    `INSERT INTO document_versions (id, doc_id, version_no, sha256, text, diff, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    uid("ver_"),
    row.id,
    row.version_no,
    row.sha256,
    row.text,
    diff ? JSON.stringify(diff) : null,
    nowIso(),
  );

  logActivity(
    user.id,
    isDuplicate ? "duplicate_detected" : "uploaded",
    row.id,
    row.name,
    isDuplicate
      ? `${category} of “${detection.matchName}” (${Math.round(detection.similarity * 100)}% match) — ${detection.reason}`
      : `Stored as original — ${detection.reason}`,
  );

  // Expiry alert
  if (fields.expiryDate) {
    const due = new Date(fields.expiryDate);
    const days = Math.round((due.getTime() - Date.now()) / 864e5);
    if (days <= 60) {
      db.prepare(
        `INSERT INTO alerts (id, user_id, doc_id, kind, message, due_date, read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      ).run(
        uid("alr_"),
        user.id,
        row.id,
        days < 0 ? "expired" : "expiring",
        days < 0
          ? `“${row.name}” expired on ${fields.expiryDate}`
          : `“${row.name}” expires on ${fields.expiryDate} (${days} day${days === 1 ? "" : "s"})`,
        fields.expiryDate,
        nowIso(),
      );
    }
  }

  return { doc: row, detection, warnings };
}

export function getDocument(id: string): DocumentRow | undefined {
  return getDb()
    .prepare("SELECT * FROM documents WHERE id = ?")
    .get(id) as DocumentRow | undefined;
}

/**
 * Returns a document only when the caller is allowed to see it. Regular users
 * can only reach their own files; admins can reach everything. A missing or
 * unauthorised id both return `undefined` so the API answers 404 and never
 * reveals whether another user's document exists.
 */
export function getOwnedDocument(
  id: string,
  user: Pick<User, "id" | "role">,
): DocumentRow | undefined {
  const doc = getDocument(id);
  if (!doc) return undefined;
  if (doc.user_id !== user.id && user.role !== "admin") return undefined;
  return doc;
}

export function listDocuments(opts: {
  userId: string;
  role: string;
  category?: string;
  q?: string;
  scope?: "all" | "originals" | "duplicates" | "review" | "expiring";
  limit?: number;
}): DocumentRow[] {
  const db = getDb();
  const where: string[] = ["status != 'deleted'"];
  const params: (string | number)[] = [];
  if (opts.role !== "admin") {
    where.push("user_id = ?");
    params.push(opts.userId);
  }
  if (opts.scope === "originals") where.push("category = 'original'");
  if (opts.scope === "duplicates")
    where.push("category IN ('Exact Duplicate','Likely Duplicate')");
  if (opts.scope === "review") where.push("status = 'review'");
  if (opts.scope === "expiring") {
    where.push("expiry_date IS NOT NULL AND expiry_date <= ?");
    params.push(new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10));
  }
  if (opts.category) {
    where.push("category = ?");
    params.push(opts.category);
  }
  if (opts.q) {
    const q = `%${opts.q.toLowerCase()}%`;
    where.push(
      "(LOWER(name) LIKE ? OR LOWER(COALESCE(doc_type,'')) LIKE ? OR LOWER(COALESCE(text,'')) LIKE ? OR LOWER(COALESCE(fields,'')) LIKE ? OR LOWER(COALESCE(reason,'')) LIKE ?)",
    );
    params.push(q, q, q, q, q);
  }
  const limit = Math.min(opts.limit ?? 200, 1000);
  // The extracted text can be large; the list endpoint omits it and the detail
  // endpoint serves it on demand.
  return db
    .prepare(
      `SELECT id, user_id, name, ext, mime, size, sha256, phash, text_source,
              doc_type, category, status, match_id, similarity, reason, breakdown,
              fields, expiry_date, risk_score, risk_report, version_group,
              version_no, storage_path, source, created_at
       FROM documents WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT ${limit}`,
    )
    .all(...params) as unknown as DocumentRow[];
}
