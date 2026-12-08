import crypto from "node:crypto";
import sharp from "sharp";

export function sha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * 64-bit difference hash (dHash) of an image buffer.
 * Robust to rescaling, re-compression, mild brightness shifts and rescans —
 * exactly the transformations that break a plain SHA-256 comparison.
 */
export async function perceptualHash(buf: Buffer): Promise<string | null> {
  try {
    const { data } = await sharp(buf)
      .greyscale()
      .resize(9, 8, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });
    let bits = "";
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        bits += data[y * 9 + x] > data[y * 9 + x + 1] ? "1" : "0";
      }
    }
    let hex = "";
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  } catch {
    return null;
  }
}

/** Hamming distance between two hex dHashes, normalised to 0..1 similarity. */
export function phashSimilarity(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  const bits = a.length * 4;
  return Math.max(0, 1 - dist / bits);
}

/**
 * Error-level-analysis style signal: re-encode the image at a fixed quality and
 * compare against the original. Regions that were pasted/edited afterwards
 * compress differently from untouched regions, so their absolute error and error
 * variance stand out. Returns a 0..1 "editing suspicion" score plus the worst
 * region. This is a heuristic signal for suspicious edits, not proof of fraud.
 */
export async function elaAnalysis(
  buf: Buffer,
): Promise<{ score: number; region: { x: number; y: number; w: number; h: number } | null }> {
  try {
    const original = await sharp(buf)
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const width = original.info.width;
    const height = original.info.height;
    const a = original.data;
    const recon = await sharp(buf).jpeg({ quality: 75 }).toBuffer();
    const rec = await sharp(recon)
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const b = rec.data;
    const n = Math.min(a.length, b.length);
    const block = 32;
    const cols = Math.max(1, Math.floor(width / block));
    const rows = Math.max(1, Math.floor(height / block));
    const cellErr = new Float64Array(cols * rows);
    const cellCount = new Float64Array(cols * rows);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const px = i % width;
      const py = (i / width) | 0;
      const c = Math.min(rows - 1, (py / block) | 0) * cols + Math.min(cols - 1, (px / block) | 0);
      const d = Math.abs(a[i] - b[i]);
      cellErr[c] += d;
      cellCount[c] += 1;
      total += d;
    }
    const meanErr = total / n;
    let maxCell = -1;
    let maxVal = 0;
    for (let c = 0; c < cellErr.length; c++) {
      const avg = cellErr[c] / Math.max(1, cellCount[c]);
      if (avg > maxVal) {
        maxVal = avg;
        maxCell = c;
      }
    }
    const ratio = meanErr > 0 ? maxVal / meanErr : 1;
    const score = Math.min(1, Math.max(0, (ratio - 1.5) / 4));
    let region: { x: number; y: number; w: number; h: number } | null = null;
    if (maxCell >= 0 && ratio > 2) {
      const cx = maxCell % cols;
      const cy = (maxCell / cols) | 0;
      region = { x: cx * block, y: cy * block, w: block, h: block };
    }
    return { score, region };
  } catch {
    return { score: 0, region: null };
  }
}
