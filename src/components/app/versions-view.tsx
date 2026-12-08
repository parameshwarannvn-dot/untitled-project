"use client";

import { useCallback, useEffect, useState } from "react";
import { GitCompare, Loader2, RotateCcw, RefreshCw } from "lucide-react";
import { api, fmtDate } from "@/lib/api-client";

interface Version {
  id: string;
  name: string;
  version_no: number;
  sha256: string;
  created_at: string;
  similarity: number | null;
  category: string;
  text: string | null;
}

interface DiffSegment {
  type: "same" | "added" | "removed";
  text: string;
}

export function VersionsView() {
  const [docs, setDocs] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [diff, setDiff] = useState<DiffSegment[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ documents: any[] }>("/api/documents?scope=all");
      setDocs(data.documents || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadVersions = useCallback(async (id: string) => {
    setSelected(id);
    setDiff(null);
    try {
      const data = await api<{ versions: Version[] }>(
        `/api/documents/${id}/versions`,
      );
      setVersions(data.versions || []);
    } catch {
      setVersions([]);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  async function compare(a: string, b: string) {
    try {
      const data = await api<{ diff: DiffSegment[] }>(
        `/api/documents/${b}/versions?compare=${a}`,
      );
      setDiff(data.diff || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not compare versions");
    }
  }

  const grouped = docs.filter((d) => d.version_no && d.version_no > 1);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Document version history
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            When an upload shares most of its content with a stored file it is
            linked as a new version instead of a fresh document.
          </p>
        </div>
        <button
          onClick={loadDocs}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3.5 text-sm hover:border-primary/60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </header>

      {error && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <section className="dc-panel p-4">
          <h2 className="mb-3 text-sm font-semibold">Documents</h2>
          {loading ? (
            <div className="grid place-items-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No documents stored yet.
            </p>
          ) : (
            <ul className="max-h-[420px] space-y-1 overflow-auto pr-1">
              {docs.map((d) => (
                <li key={d.id}>
                  <button
                    onClick={() => loadVersions(d.id)}
                    className={`w-full rounded-xl px-3 py-2 text-left transition ${
                      selected === d.id
                        ? "bg-primary/15 text-foreground"
                        : "hover:bg-background/50"
                    }`}
                  >
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    <p className="text-xs text-muted-foreground">
                      version {d.version_no} · {d.category}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dc-panel p-4">
          <h2 className="mb-3 text-sm font-semibold">
            {selected ? "Version history" : "Select a document"}
          </h2>
          {!selected ? (
            <p className="text-sm text-muted-foreground">
              Choose a document on the left to see its revisions.
            </p>
          ) : versions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No revisions recorded for this document.
            </p>
          ) : (
            <>
              <ul className="space-y-2">
                {versions.map((v) => (
                  <li
                    key={v.id}
                    className="rounded-xl border border-border/70 bg-background/40 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                        v{v.version_no}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {v.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {fmtDate(v.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                      {v.sha256}
                    </p>
                  </li>
                ))}
              </ul>

              {versions.length > 1 && (
                <div className="mt-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <GitCompare className="h-4 w-4 text-primary" /> Compare two
                    versions
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {versions.slice(0, 3).map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          if (!selected) return;
                          void compare(selected, v.id);
                          void loadVersions(selected);
                        }}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs hover:border-primary/60"
                      >
                        v{v.version_no}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {diff && (
                <div className="mt-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <RotateCcw className="h-4 w-4 text-primary" /> Changed text
                  </h3>
                  <p className="rounded-xl border border-border/70 bg-background/40 p-3 text-xs leading-relaxed">
                    {diff.map((seg, i) => (
                      <span
                        key={i}
                        className={
                          seg.type === "added"
                            ? "rounded bg-emerald-500/20 px-1 text-emerald-200"
                            : seg.type === "removed"
                              ? "rounded bg-rose-500/20 px-1 text-rose-200 line-through"
                              : "text-muted-foreground"
                        }
                      >
                        {seg.text}{" "}
                      </span>
                    ))}
                  </p>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {grouped.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {grouped.length} document(s) currently sit in a version group — an
          updated copy was detected rather than a brand new file.
        </p>
      )}
    </div>
  );
}
