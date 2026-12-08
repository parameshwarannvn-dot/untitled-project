"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, Search, Sparkles, X } from "lucide-react";
import { api, fmtDate, fmtSize } from "@/lib/api-client";
import { CategoryBadge, PreviewDialog, RiskBadge, type DocRow } from "./document-parts";

const SUGGESTIONS = [
  "Find my first semester marks card",
  "Show certificates that expire soon",
  "Documents issued to Aisha",
  "Bank statements",
];

export function SearchView() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<(DocRow & { relevance?: number })[]>([]);
  const [interpreted, setInterpreted] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<DocRow | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const run = useCallback(async (query: string) => {
    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      setInterpreted(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await api<{
        results: (DocRow & { relevance: number })[];
        interpreted: string | null;
      }>(`/api/search?q=${encodeURIComponent(query)}`);
      setResults(data.results || []);
      setInterpreted(data.interpreted);
      setSearched(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => run(q), 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q, run]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Smart Search</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search by file name, document type, document number, extracted text,
          person&apos;s name or upload date — or ask in plain language.
        </p>
      </header>

      <section className="dc-panel p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. Find my first semester marks card"
            aria-label="Search documents"
            className="h-13 w-full rounded-2xl border border-input bg-background/60 py-3.5 pl-12 pr-11 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          {q && (
            <button
              onClick={() => setQ("")}
              aria-label="Clear search"
              className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setQ(s)}
              className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      {interpreted && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Interpreted as a search for{" "}
          <span className="font-medium text-foreground">{interpreted}</span>.
        </p>
      )}

      {error && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {busy && (
        <div className="grid place-items-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      )}

      {!busy && searched && (
        <section className="dc-panel p-4">
          <h2 className="mb-3 text-sm font-semibold">
            {results.length} result{results.length === 1 ? "" : "s"}
          </h2>
          {results.length === 0 ? (
            <div className="py-10 text-center">
              <Search className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">Nothing matched this search</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                Try a shorter phrase, a document number, or upload the document you
                are looking for so it can be indexed.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {results.map((d) => (
                <li
                  key={d.id}
                  className="dc-panel dc-hover flex flex-wrap items-center gap-3 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {d.doc_type || "Unclassified"} · {fmtSize(d.size)} ·{" "}
                      {fmtDate(d.created_at)}
                    </p>
                  </div>
                  <CategoryBadge category={d.category} />
                  <RiskBadge score={d.risk_score} />
                  <button
                    onClick={() => setSelected(d)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs hover:border-primary/60"
                  >
                    Preview
                  </button>
                  <a
                    href={`/api/documents/${d.id}/file?download=1`}
                    aria-label={`Download ${d.name}`}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:border-primary/60"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!searched && (
        <section className="dc-panel p-4">
          <h2 className="mb-2 text-sm font-semibold">What you can search</h2>
          <ul className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
            {[
              "File name — “marks card”",
              "Document type — “certificate”, “invoice”, “bank statement”",
              "Document number — “REG-2024-1182”",
              "Full OCR text — any word printed on the page",
              "Person's name — as extracted from the document",
              "Upload date — combined with any other keyword",
            ].map((t) => (
              <li key={t} className="rounded-xl border border-border/60 bg-background/40 px-3 py-2">
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}

      <PreviewDialog doc={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
