import { createWorker, type Worker } from "tesseract.js";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export interface ExtractedText {
  text: string;
  source: "pdf-text" | "ocr" | "plain" | "none";
  pages: number;
  warnings: string[];
}

let workerPromise: Promise<Worker> | null = null;

/** Where the OCR worker, WASM core and language data live on disk. */
function ocrPaths() {
  const root = process.cwd();
  return {
    workerPath: path.join(
      root,
      "node_modules/tesseract.js/src/worker-script/node/index.js",
    ),
    cachePath: path.join(root, "data/ocr-lang"),
    langPath: path.join(root, "data/ocr-lang"),
  };
}

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker("eng", 1, {
      ...ocrPaths(),
      logger: () => {},
    }).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

export async function shutdownOcr() {
  if (workerPromise) {
    const w = await workerPromise;
    workerPromise = null;
    await w.terminate();
  }
}

async function ocrBuffer(buf: Buffer): Promise<string> {
  const worker = await getWorker();
  const { data } = await worker.recognize(buf);
  return (data.text || "").trim();
}

export function isPdf(buf: Buffer, mime?: string): boolean {
  if (mime === "application/pdf") return true;
  return buf.length > 4 && buf.subarray(0, 4).toString("latin1") === "%PDF";
}

export function isImage(mime: string, ext: string): boolean {
  return (
    mime.startsWith("image/") ||
    ["png", "jpg", "jpeg", "webp", "bmp", "tif", "tiff"].includes(ext.toLowerCase())
  );
}

/** Text layer of a PDF (fast path). Returns "" for scanned/image-only PDFs. */
export async function pdfTextLayer(buf: Buffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await (pdfjs.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: false,
  }) as unknown as { promise: Promise<any> }).promise;
  let out = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    out +=
      content.items
        .map((i: { str?: string }) => (i.str ? i.str : ""))
        .join(" ") + "\n";
  }
  await (doc as any).destroy?.();
  return out.trim();
}

/** Distinct font names used in a PDF body — a signal for pasted/edited regions. */
export async function pdfFonts(buf: Buffer): Promise<string[]> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await (pdfjs.getDocument({
      data: new Uint8Array(buf),
      useSystemFonts: false,
    }) as unknown as { promise: Promise<any> }).promise;
    const fonts = new Set<string>();
    for (let p = 1; p <= Math.min(doc.numPages, 5); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ("fontName" in item && item.fontName) fonts.add(String(item.fontName));
      }
    }
    await (doc as any).destroy?.();
    return Array.from(fonts);
  } catch {
    return [];
  }
}

/** Render PDF pages to PNG buffers (used for OCR and perceptual hashing). */
export async function pdfPageImages(
  buf: Buffer,
  maxPages = 3,
  scale = 1.6,
): Promise<Buffer[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = await import("@napi-rs/canvas");
  const doc = await (pdfjs.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: false,
  }) as unknown as { promise: Promise<any> }).promise;
  const images: Buffer[] = [];
  const pages = Math.min(doc.numPages, maxPages);
  for (let p = 1; p <= pages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as never, viewport, canvas: canvas as never }).promise;
    images.push(canvas.toBuffer("image/png"));
  }
  await (doc as any).destroy?.();
  return images;
}

/**
 * Full text extraction pipeline: PDF text layer first, OCR fallback for
 * scanned pages and images, plain-text decode for text files.
 */
export async function extractText(
  buf: Buffer,
  mime: string,
  ext: string,
): Promise<ExtractedText> {
  const warnings: string[] = [];
  if (isPdf(buf, mime)) {
    let text = "";
    try {
      text = await pdfTextLayer(buf);
    } catch (e) {
      warnings.push(`PDF text layer failed: ${(e as Error).message}`);
    }
    if (text && text.replace(/\s/g, "").length > 25) {
      return { text, source: "pdf-text", pages: 0, warnings };
    }
    try {
      const pages = await pdfPageImages(buf, 3);
      const chunks: string[] = [];
      for (const img of pages) chunks.push(await ocrBuffer(img));
      const ocrText = chunks.filter(Boolean).join("\n").trim();
      if (ocrText) {
        return { text: ocrText, source: "ocr", pages: pages.length, warnings };
      }
      warnings.push("No text could be read from this PDF (it may be blank or image-only).");
      return { text: "", source: "none", pages: pages.length, warnings };
    } catch (e) {
      warnings.push(`OCR fallback failed: ${(e as Error).message}`);
      return { text: "", source: "none", pages: 0, warnings };
    }
  }
  if (isImage(mime, ext)) {
    try {
      const text = await ocrBuffer(buf);
      return { text, source: "ocr", pages: 1, warnings };
    } catch (e) {
      warnings.push(`OCR failed: ${(e as Error).message}`);
      return { text: "", source: "none", pages: 0, warnings };
    }
  }
  if (mime.startsWith("text/") || ["txt", "md", "csv", "json", "xml", "html"].includes(ext.toLowerCase())) {
    return { text: buf.toString("utf8").slice(0, 200000), source: "plain", pages: 0, warnings };
  }
  warnings.push("Unsupported content type for text extraction.");
  return { text: "", source: "none", pages: 0, warnings };
}

/** Writes a temp file (used for interop with tools that need paths). */
export async function tempFile(buf: Buffer, ext: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "docucheck-"));
  const file = path.join(dir, `file.${ext || "bin"}`);
  await fs.writeFile(file, buf);
  return file;
}
