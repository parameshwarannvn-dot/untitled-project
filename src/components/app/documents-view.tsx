"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Copy,
  Download,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { api, fmtDate, fmtSize, relative } from "@/lib/api-client";
import { CategoryBadge, PreviewDialog, RiskBadge, type DocRow } from "./document-parts";
import { CompareDialog } from "./compare-dialog";
import { Uploader } from "./uploader";

type Mode = "originals" | "duplicates";

export function DocumentsView({ mode }: { mode: Mode }) {
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<DocRow | null>(null);
  const [comparing, setComparing] = useState<DocRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ documents: DocRow[] }>(
        `/api/documents?scope=${mode}`,
      );
      setDocs(data.documents || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load documents");
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return docs;
    return docs.filter((d) =>
      `${d.name} ${d.doc_type || ""} ${d.reason || ""} ${d.fields || ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [docs, q]);

  async function act(doc: DocRow, action: string) {
    setBusyId(doc.id);
    try {
      await api(`/api/documents/${doc.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const isDup = mode === "duplicates";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {isDup ? "Duplicate documents" : "Original documents"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isDup
              ? "Files that matched something already in the vault. Confirm or promote them after review."
              : "Registered unique files. Originals are never overwritten — uploads with new content become new versions."}
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3.5 text-sm hover:border-primary/60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </header>

      {!isDup && (
        <section className="dc-panel p-4">
          <h2 className="mb-3 text-sm font-semibold">Upload documents</h2>
          <Uploader onDone={load} />
        </section>
      )}

      <section className="dc-panel p-4">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by name, type or extracted details…"
              aria-label="Filter documents"
              className="h-11 w-full rounded-xl border border-input bg-background/60 pl-9 pr-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {filtered.length} of {docs.length} shown
          </span>
        </div>

        {error && (
          <p
            role="alert"
            className="mb-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {loading ? (
          <div className="grid place-items-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center">
            <FileText className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" />
            <p className="text-sm font-medium">
              {q
                ? "No documents match this filter"
                : isDup
                  ? "No duplicates found"
                  : "No originals yet"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
              {q
                ? "Try a different keyword, or clear the filter to see everything."
                : isDup
                  ? "Everything you have uploaded so far is unique — nothing matched a stored document."
                  : "Upload a document to register it as an original."}
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filtered.map((d) => (
              <li
                key={d.id}
                className="dc-panel dc-hover flex flex-wrap items-center gap-3 p-3"
              >
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-background/60 text-[10px] font-bold uppercase text-primary">
                  {(d.ext || "file").slice(0, 4)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{d.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.doc_type || "Unclassified"} · {fmtSize(d.size)} · uploaded{" "}
                    {relative(d.created_at)}
                    {d.version_no > 1 ? ` · version ${d.version_no}` : ""}
                  </p>
                  {isDup && d.reason && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {d.reason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={d.category} />
                  <RiskBadge score={d.risk_score} />
                  {d.similarity !== null && (
                    <span className="text-xs text-muted-foreground">
                      {Math.round((d.similarity ?? 0) * 100)}% match
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setSelected(d)}
                    aria-label={`Preview ${d.name}`}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:border-primary/60"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <a
                    href={`/api/documents/${d.id}/file?download=1`}
                    aria-label={`Download ${d.name}`}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:border-primary/60"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                  {isDup && (
                    <button
                      onClick={() => setComparing(d)}
                      aria-label={`Compare ${d.name} with its match`}
                      title="Compare with the matched original"
                      className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:border-primary/60"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </button>
                  )}
                  {isDup && (
                    <button
                      onClick={() => act(d, "promote")}
                      disabled={busyId === d.id}
                      title="Move to originals"
                      aria-label={`Move ${d.name} to originals`}
                      className="grid h-9 w-9 place-items-center rounded-lg border border-border text-primary hover:bg-primary/15 disabled:opacity-50"
                    >
                      {busyId === d.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PreviewDialog doc={selected} onClose={() => setSelected(null)} onChanged={load} />
      <CompareDialog duplicate={comparing} onClose={() => setComparing(null)} />

      {isDup && (
        <section className="dc-panel p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Copy className="h-4 w-4 text-rose-400" /> How duplicates are handled
          </h2>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            <li>
              • Every upload is compared against all stored documents using SHA-256,
              perceptual hashing, OCR text, TF-IDF cosine and semantic embeddings.
            </li>
            <li>
              • Matches are stored separately from originals and never overwrite
              them — both files stay safe in the vault.
            </li>
            <li>
              • A flag never authenticates a document: a reviewer confirms the
              duplicate or moves it back to originals.
            </li>
          </ul>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <ShieldAlert className="h-4 w-4" />
            {docs.filter((d) => d.status === "review").length} document(s) awaiting
            manual review.
          </div>
        </section>
      )}
    </div>
  );
}
