/**
 * File-type helpers shared by the upload, verify and scan endpoints.
 *
 * The client-supplied MIME type is never trusted: the stored and served type is
 * derived from the (whitelisted) extension, and the bytes are checked against a
 * magic-number signature where the format has one. This stops an HTML/script
 * payload renamed to `.png` from being served back as a document.
 */

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;

export const ALLOWED_EXTENSIONS = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "bmp",
  "tif",
  "tiff",
  "txt",
] as const;

export type AllowedExt = (typeof ALLOWED_EXTENSIONS)[number];

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  txt: "text/plain; charset=utf-8",
};

export function extOf(filename: string): string {
  return (filename.split(".").pop() || "").toLowerCase();
}

export function isAllowedExt(ext: string): ext is AllowedExt {
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext);
}

export function mimeForExt(ext: string): string {
  return MIME_BY_EXT[ext.toLowerCase()] || "application/octet-stream";
}

function startsWith(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, i) => buf[offset + i] === b);
}

/** Validates that the file's leading bytes match its claimed extension. */
export function magicBytesMatch(buf: Buffer, ext: string): boolean {
  switch (ext.toLowerCase()) {
    case "pdf":
      return buf.subarray(0, 5).toString("latin1") === "%PDF-";
    case "png":
      return startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
    case "jpeg":
      return startsWith(buf, [0xff, 0xd8, 0xff]);
    case "webp":
      return (
        buf.subarray(0, 4).toString("latin1") === "RIFF" &&
        buf.subarray(8, 12).toString("latin1") === "WEBP"
      );
    case "bmp":
      return buf.subarray(0, 2).toString("latin1") === "BM";
    case "tif":
    case "tiff":
      return startsWith(buf, [0x49, 0x49, 0x2a, 0x00]) || startsWith(buf, [0x4d, 0x4d, 0x00, 0x2a]);
    case "txt":
      // Plain text has no signature; reject anything containing NUL bytes so
      // binary blobs cannot masquerade as text.
      return !buf.subarray(0, 4096).includes(0);
    default:
      return false;
  }
}

export interface FileValidation {
  ok: boolean;
  ext: string;
  mime: string;
  error?: string;
}

/** Size + extension + magic-byte validation for an incoming upload. */
export function validateFile(
  buf: Buffer,
  filename: string,
  maxBytes = MAX_UPLOAD_BYTES,
): FileValidation {
  const ext = extOf(filename);
  if (!isAllowedExt(ext)) {
    return {
      ok: false,
      ext,
      mime: "application/octet-stream",
      error: `Unsupported file type .${ext || "(none)"}. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`,
    };
  }
  if (buf.length === 0) {
    return { ok: false, ext, mime: mimeForExt(ext), error: "The file is empty" };
  }
  if (buf.length > maxBytes) {
    return {
      ok: false,
      ext,
      mime: mimeForExt(ext),
      error: `File is larger than ${Math.round(maxBytes / 1024 / 1024)} MB`,
    };
  }
  if (!magicBytesMatch(buf, ext)) {
    return {
      ok: false,
      ext,
      mime: mimeForExt(ext),
      error: `The file contents do not look like a valid .${ext} file`,
    };
  }
  return { ok: true, ext, mime: mimeForExt(ext) };
}
