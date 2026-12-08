"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Crop,
  FileUp,
  Loader2,
  RotateCcw,
  Save,
  ScanLine,
  Sliders,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { CategoryBadge } from "./document-parts";

type Stage = "idle" | "capture" | "adjust" | "result";

interface ScanResult {
  text: string;
  text_source: string;
  fields: any;
  detection: any;
  warnings: string[];
}

export function ScannerView() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [stage, setStage] = useState<Stage>("idle");
  const [image, setImage] = useState<string | null>(null);
  const [crop, setCrop] = useState({ top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 });
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(115);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [saved, setSaved] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  async function startCamera() {
    setError(null);
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setStage("capture");
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch (e) {
      setCameraError(
        e instanceof Error && e.name === "NotAllowedError"
          ? "Camera permission was denied. You can still upload a photo or PDF."
          : "No camera is available on this device. Upload an image instead.",
      );
      setStage("idle");
    }
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = canvasRef.current ?? document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();
    const dataUrl = canvas.toDataURL("image/png");
    setImage(dataUrl);
    setBlob(null);
    setStage("adjust");
  }

  function handleFile(file: File) {
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result as string);
      setBlob(file);
      setStage("adjust");
    };
    reader.readAsDataURL(file);
  }

  /** Crops and enhances the captured image, returning a PNG blob. */
  const renderAdjusted = useCallback(async (): Promise<Blob | null> => {
    if (!image) return null;
    const img = new Image();
    await new Promise((resolve) => {
      img.onload = resolve;
      img.src = image;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const sx = w * crop.left;
    const sy = h * crop.top;
    const sw = w * (1 - crop.left - crop.right);
    const sh = h * (1 - crop.top - crop.bottom);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) grayscale(12%)`;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.filter = "none";
    return new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png"),
    );
  }, [image, crop, brightness, contrast]);

  async function analyze() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const b = (await renderAdjusted()) ?? blob;
      if (!b) throw new Error("Could not prepare the scan image");
      const form = new FormData();
      form.append("file", new File([b], "scan.png", { type: "image/png" }));
      const data = await api<ScanResult>("/api/scan/analyze", {
        method: "POST",
        body: form,
      });
      setResult(data);
      setStage("result");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not analyse the scan");
    } finally {
      setBusy(false);
    }
  }

  async function saveToVault() {
    setBusy(true);
    setError(null);
    try {
      const b = (await renderAdjusted()) ?? blob;
      if (!b) throw new Error("Could not prepare the scan image");
      const form = new FormData();
      form.append("files", new File([b], `scan-${Date.now()}.png`, { type: "image/png" }));
      form.append("source", "scan");
      const data = await api<{ results: any[] }>("/api/documents/upload", {
        method: "POST",
        body: form,
      });
      const first = data.results?.[0];
      if (first?.error) throw new Error(first.error);
      setResult((r) =>
        r
          ? {
              ...r,
              detection: {
                ...r.detection,
                matchName: first?.detection?.matchName ?? r.detection?.matchName,
                comparedCount: first?.detection?.comparedCount ?? r.detection?.comparedCount,
              },
            }
          : r,
      );
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the scan");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    stopCamera();
    setStage("idle");
    setImage(null);
    setBlob(null);
    setResult(null);
    setSaved(false);
    setError(null);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Smart OCR Scanner</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Capture a page with the camera, straighten the edges, boost clarity,
          extract the text and compare it with every document in the vault.
        </p>
      </header>

      {cameraError && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          {cameraError}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {stage === "idle" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <button
            onClick={startCamera}
            className="dc-panel dc-hover flex flex-col items-center gap-3 p-8 text-center"
          >
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary">
              <Camera className="h-7 w-7" />
            </span>
            <span className="text-sm font-medium">Scan with camera</span>
            <span className="text-xs text-muted-foreground">
              Uses the rear camera on phones and webcams on laptops.
            </span>
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="dc-panel dc-hover flex flex-col items-center gap-3 p-8 text-center"
          >
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-cyan-400/15 text-cyan-300">
              <FileUp className="h-7 w-7" />
            </span>
            <span className="text-sm font-medium">Upload image or PDF</span>
            <span className="text-xs text-muted-foreground">
              PDF, JPG, JPEG, PNG, WEBP.
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {stage === "capture" && (
        <div className="dc-panel overflow-hidden">
          <div className="relative aspect-4/3 bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-contain"
            />
            <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-cyan-300/80">
              <span className="absolute inset-x-0 top-1/2 h-0.5 bg-cyan-300/60 shadow-[0_0_16px_#22d3ee] animate-pulse" />
            </div>
          </div>
          <div className="flex items-center justify-center gap-4 p-4">
            <button
              onClick={reset}
              aria-label="Cancel scanning"
              className="grid h-11 w-11 place-items-center rounded-full border border-border"
            >
              <X className="h-5 w-5" />
            </button>
            <button
              onClick={captureFrame}
              aria-label="Capture photo"
              className="h-16 w-16 rounded-full border-4 border-white bg-transparent transition hover:scale-95"
            >
              <span className="mx-auto block h-11 w-11 rounded-full bg-white" />
            </button>
            <button
              onClick={startCamera}
              aria-label="Restart camera"
              className="grid h-11 w-11 place-items-center rounded-full border border-border"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {stage === "adjust" && image && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="dc-panel overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="Captured document" className="w-full object-contain" />
          </div>
          <div className="space-y-4">
            <div className="dc-panel p-4">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Crop className="h-4 w-4 text-primary" /> Crop edges
              </h2>
              {(
                [
                  ["top", "Top"],
                  ["right", "Right"],
                  ["bottom", "Bottom"],
                  ["left", "Left"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="mb-2">
                  <label htmlFor={`crop-${key}`} className="text-xs text-muted-foreground">
                    {label} trim — {Math.round(crop[key] * 100)}%
                  </label>
                  <input
                    id={`crop-${key}`}
                    type="range"
                    min={0}
                    max={0.3}
                    step={0.01}
                    value={crop[key]}
                    onChange={(e) =>
                      setCrop({ ...crop, [key]: Number(e.target.value) })
                    }
                    className="w-full accent-[#60a5fa]"
                  />
                </div>
              ))}
            </div>

            <div className="dc-panel p-4">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Sliders className="h-4 w-4 text-primary" /> Improve clarity
              </h2>
              <div className="mb-2">
                <label htmlFor="brightness" className="text-xs text-muted-foreground">
                  Brightness — {brightness}%
                </label>
                <input
                  id="brightness"
                  type="range"
                  min={60}
                  max={160}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-[#60a5fa]"
                />
              </div>
              <div>
                <label htmlFor="contrast" className="text-xs text-muted-foreground">
                  Contrast — {contrast}%
                </label>
                <input
                  id="contrast"
                  type="range"
                  min={60}
                  max={180}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-[#60a5fa]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={analyze}
                disabled={busy}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ScanLine className="h-4 w-4" />
                )}
                {busy ? "Analysing…" : "Extract text & compare"}
              </button>
              <button
                onClick={reset}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm"
              >
                <RotateCcw className="h-4 w-4" /> Retake
              </button>
            </div>
          </div>
        </div>
      )}

      {stage === "result" && result && (
        <div className="space-y-4">
          <div className="dc-panel p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">Scan analysis</h2>
              <CategoryBadge category={result.detection?.category ?? "No Match Found"} />
              {saved && (
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Saved to vault
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {result.detection?.reason ??
                "The scan was compared against every stored document."}
            </p>
            {result.detection?.matchName && (
              <p className="mt-1 text-sm">
                Closest match:{" "}
                <span className="font-medium text-primary">
                  {result.detection.matchName}
                </span>{" "}
                ({Math.round((result.detection.similarity ?? 0) * 100)}% similar) across{" "}
                {result.detection.comparedCount} stored document(s).
              </p>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="dc-panel p-4">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-primary" /> Recognised details
              </h2>
              {result.fields && (
                <dl className="space-y-1.5 text-xs">
                  {[
                    ["Type", result.fields.docType],
                    ["Document number", result.fields.documentNumber],
                    ["Name", result.fields.personName],
                    ["Issued on", result.fields.issueDate],
                    ["Expires on", result.fields.expiryDate],
                    ["Authority", result.fields.issuingAuthority],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k as string} className="flex gap-2">
                        <dt className="w-28 shrink-0 text-muted-foreground">{k}</dt>
                        <dd className="min-w-0 break-words">{v as string}</dd>
                      </div>
                    ))}
                  {!Object.values(result.fields).some(Boolean) && (
                    <p className="text-muted-foreground">
                      No structured fields were detected — the text may need a
                      clearer capture.
                    </p>
                  )}
                </dl>
              )}
              {result.warnings?.map((w: string, i: number) => (
                <p key={i} className="mt-2 text-xs text-amber-300">
                  {w}
                </p>
              ))}
            </div>
            <div className="dc-panel p-4">
              <h2 className="mb-2 text-sm font-semibold">Extracted text</h2>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-background/60 p-3 font-mono text-xs leading-relaxed">
                {result.text || "No text was recognised in this scan."}
              </pre>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={saveToVault}
              disabled={busy || saved}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saved ? "Saved" : "Save to vault"}
            </button>
            <button
              onClick={reset}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm"
            >
              <RotateCcw className="h-4 w-4" /> Scan another
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
