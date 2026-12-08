"use client";

import { useEffect, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  Loader2,
  ShieldAlert,
  Trash2,
  X,
  ArrowLeftRight,
  Upload,
} from "lucide-react";
import { api, fmtDate, fmtSize, relative, CATEGORY_STYLES } from "@/lib/api-client";

export interface DocRow {
  id: string;
  name: string;
  ext: string;
  mime: string;
  size: number;
  sha256: string;
  doc_type: string | null;
  category: string;
  status: string;
  match_id: string | null;
  similarity: number | null;
  reason: string | null;
  fields: string | null;
  text?: string | null;
  expiry_date: string | null;
  risk_score: number | null;
  version_no: number;
  created_at: string;
}

export function CategoryBadge({ category }: { category: string }) {
  const cls =
    CATEGORY_STYLES[category] ??
    "border-border bg-muted text-muted-foreground";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {category}
    </span>
  );
}

export function RiskBadge({ score }: { score: number | null }) {
  if (score === null || score === undefined) return null;
  const level = score >= 55 ? "high" : score >= 25 ? "medium" : "low";
  const cls =
    level === "high"
      ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
      : level === "medium"
        ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      <ShieldAlert className="h-3 w-3" /> Risk {score}/100
    </span>
  );
}

/** Secure preview: the file is streamed through an authenticated endpoint. */
export function PreviewDialog({
  doc,
  onClose,
  onChanged,
}: {
  doc: DocRow | null;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [match, setMatch] = useState<any>(null);

  useEffect(() => {
    if (!doc) {
      setText(null);
      setMatch(null);
      setError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/documents/${doc.id}/analysis`, {
          credentials: "include",
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Could not load analysis");
        setText(data.text || "");
        const detail = await fetch(`/api/documents/${doc.id}`, {
          credentials: "include",
        }).then((r) => r.json());
        if (!cancelled) setMatch(detail.match || null);
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Could not load analysis");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc?.id]);

  if (!doc) return null;
  const current = doc;
  const isImage = current.mime.startsWith("image/");
  const isPdf = current.mime === "application/pdf";

  async function act(action: string) {
    setBusy(true);
    try {
      await api(`/api/documents/${current.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      onChanged?.();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Remove “${current.name}” from the vault?`)) return;
    setBusy(true);
    try {
      await api(`/api/documents/${current.id}`, { method: "DELETE" });
      onChanged?.();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const fields = doc.fields ? JSON.parse(doc.fields) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="dc-panel flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
          <FileText className="h-5 w-5 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{doc.name}</p>
            <p className="text-xs text-muted-foreground">
              {fmtSize(doc.size)} · {doc.doc_type || "Unclassified"} · uploaded{" "}
              {fmtDate(doc.created_at)}
            </p>
          </div>
          <a
            href={`/api/documents/${doc.id}/file?download=1`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs hover:border-primary/60"
            aria-label="Download document"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </a>
          <button
            onClick={onClose}
            aria-label="Close preview"
            className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:border-primary/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-auto p-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="dc-panel flex min-h-[280px] items-center justify-center overflow-auto bg-background/60 p-2">
            {loading ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/documents/${doc.id}/file`}
                alt={doc.name}
                className="max-h-[60vh] w-auto rounded-lg"
              />
            ) : isPdf ? (
              <iframe
                title={doc.name}
                src={`/api/documents/${doc.id}/file`}
                className="h-[60vh] w-full rounded-lg bg-white"
              />
            ) : (
              <pre className="max-h-[60vh] w-full overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
                {text || "No text preview available."}
              </pre>
            )}
          </div>

          <div className="space-y-3">
            <div className="dc-panel p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Detection
              </p>
              <div className="flex flex-wrap gap-2">
                <CategoryBadge category={doc.category} />
                <RiskBadge score={doc.risk_score} />
              </div>
              {doc.similarity !== null && (
                <p className="mt-2 text-sm">
                  Similarity{" "}
                  <span className="font-semibold text-primary">
                    {Math.round(doc.similarity * 100)}%
                  </span>
                </p>
              )}
              {doc.reason && (
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {doc.reason}
                </p>
              )}
              {match && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ArrowLeftRight className="h-3.5 w-3.5" /> Matches{" "}
                  <span className="text-foreground">{match.name}</span>
                </p>
              )}
            </div>

            {fields && (
              <div className="dc-panel p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Extracted details
                </p>
                <dl className="space-y-1.5 text-xs">
                  {[
                    ["Type", fields.docType],
                    ["Document number", fields.documentNumber],
                    ["Name", fields.personName],
                    ["Issued", fields.issueDate],
                    ["Expires", fields.expiryDate],
                    ["Authority", fields.issuingAuthority],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k as string} className="flex gap-2">
                        <dt className="w-28 shrink-0 text-muted-foreground">{k}</dt>
                        <dd className="min-w-0 break-words">{v as string}</dd>
                      </div>
                    ))}
                  {!Object.values(fields).some(Boolean) && (
                    <p className="text-muted-foreground">
                      No structured fields were detected in this document.
                    </p>
                  )}
                </dl>
              </div>
            )}

            <div className="dc-panel p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Actions
              </p>
              <div className="flex flex-wrap gap-2">
                {doc.category !== "original" && (
                  <button
                    onClick={() => act("promote")}
                    disabled={busy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/50 bg-primary/15 px-3 text-xs font-medium hover:bg-primary/25 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" /> Move to originals
                  </button>
                )}
                {doc.status === "review" && (
                  <button
                    onClick={() => act("confirm_duplicate")}
                    disabled={busy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs hover:border-primary/60 disabled:opacity-50"
                  >
                    <Eye className="h-3.5 w-3.5" /> Confirm duplicate
                  </button>
                )}
                <button
                  onClick={remove}
                  disabled={busy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-destructive/40 px-3 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                Duplicate flags never mark a document as authentic automatically —
                a reviewer always confirms.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
