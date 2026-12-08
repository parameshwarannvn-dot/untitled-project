"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { api, fmtSize } from "@/lib/api-client";
import { CategoryBadge, RiskBadge, type DocRow } from "./document-parts";

interface UploadResult {
  file: string;
  error?: string;
  document?: DocRow;
  detection?: any;
  warnings?: string[];
}

export function Uploader({
  source = "upload",
  onDone,
  compact,
}: {
  source?: "upload" | "scan" | "mobile";
  onDone?: () => void;
  compact?: boolean;
}) {
  const [results, setResults] = useState<UploadResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    setError(null);
    setResults([]);
    try {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      form.append("source", source);
      const data = await api<{ results: UploadResult[] }>(
        "/api/documents/upload",
        { method: "POST", body: form },
      );
      setResults(data.results || []);
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(Array.from(e.dataTransfer.files));
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        className={`dc-panel cursor-pointer border-dashed p-6 text-center transition ${
          compact ? "" : "py-10"
        } ${drag ? "border-primary bg-primary/10" : "hover:border-primary/60"}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff,.txt"
          className="hidden"
          onChange={(e) => {
            upload(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        {busy ? (
          <>
            <Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-primary" />
            <p className="text-sm font-medium">Analysing documents…</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Hashing, OCR and comparing against every stored document.
            </p>
          </>
        ) : (
          <>
            <UploadCloud className="mx-auto mb-3 h-7 w-7 text-primary" />
            <p className="text-sm font-medium">
              Drop documents here or click to browse
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              PDF, JPG, JPEG, PNG, WEBP or TXT · up to 40 MB each
            </p>
          </>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {results.map((r, i) => (
        <div key={i} className="dc-panel p-3">
          <div className="flex flex-wrap items-center gap-2">
            {r.error ? (
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {r.file}
            </span>
            {r.document && (
              <>
                <CategoryBadge category={r.document.category} />
                <RiskBadge score={r.document.risk_score} />
                {r.document.similarity !== null && (
                  <span className="text-xs text-muted-foreground">
                    {Math.round((r.document.similarity ?? 0) * 100)}% match
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  {fmtSize(r.document.size)}
                </span>
              </>
            )}
          </div>
          {r.error && <p className="mt-1 text-xs text-rose-300">{r.error}</p>}
          {r.document?.reason && (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {r.document.reason}
            </p>
          )}
          {r.document?.match_id && (
            <p className="mt-1 text-xs text-muted-foreground">
              Matched against:{" "}
              <span className="text-foreground">{r.detection?.matchName}</span> ·{" "}
              {r.detection?.comparedCount} document
              {r.detection?.comparedCount === 1 ? "" : "s"} compared
            </p>
          )}
          {r.warnings?.map((w: string, k: number) => (
            <p key={k} className="mt-1 text-xs text-amber-300">
              {w}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
