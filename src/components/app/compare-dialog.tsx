"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Loader2, X } from "lucide-react";
import { api } from "@/lib/api-client";
import type { DocRow } from "./document-parts";

/** Side-by-side comparison of a duplicate and the document it matched. */
export function CompareDialog({
  duplicate,
  onClose,
}: {
  duplicate: DocRow | null;
  onClose: () => void;
}) {
  const [original, setOriginal] = useState<DocRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!duplicate?.match_id) {
      setOriginal(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const detail = await api<{ document: DocRow; match: DocRow | null }>(
          `/api/documents/${duplicate.id}`,
        );
        if (!cancelled) setOriginal(detail.match ?? null);
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Could not load the match");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [duplicate?.id, duplicate?.match_id]);

  if (!duplicate) return null;

  const renderPreview = (doc: DocRow | null, label: string, kind: string) => (
    <div className="min-w-0">
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] ${
            kind === "Duplicate"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          {kind}
        </span>
        {label}
      </p>
      <div className="dc-panel grid min-h-[220px] place-items-center overflow-hidden bg-background/60 p-2">
        {!doc ? (
          <p className="p-6 text-center text-xs text-muted-foreground">
            The matched document is no longer in the vault.
          </p>
        ) : doc.mime.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/documents/${doc.id}/file`}
            alt={doc.name}
            className="max-h-[46vh] w-auto rounded-lg"
          />
        ) : doc.mime === "application/pdf" ? (
          <iframe
            title={doc.name}
            src={`/api/documents/${doc.id}/file`}
            className="h-[46vh] w-full rounded-lg bg-white"
          />
        ) : (
          <pre className="max-h-[46vh] w-full overflow-auto whitespace-pre-wrap break-words p-3 text-left font-mono text-[11px]">
            {doc.text?.slice(0, 4000) || "No text preview available."}
          </pre>
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="dc-panel flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
          <ArrowLeftRight className="h-5 w-5 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              Compare — {duplicate.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {Math.round((duplicate.similarity ?? 0) * 100)}% similarity ·{" "}
              {duplicate.reason}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close comparison"
            className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:border-primary/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="m-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="grid flex-1 gap-4 overflow-auto p-4 md:grid-cols-2">
          {loading ? (
            <div className="col-span-2 grid place-items-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            <>
              {renderPreview(duplicate, duplicate.name, "Duplicate")}
              {renderPreview(original, original?.name ?? "Matched document", "Original")}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
