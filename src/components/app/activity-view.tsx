"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, RefreshCw } from "lucide-react";
import { api, fmtDate, relative } from "@/lib/api-client";

const ACTION_STYLE: Record<string, string> = {
  uploaded: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  duplicate_detected: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  promoted: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  confirmed_duplicate: "border-orange-500/40 bg-orange-500/10 text-orange-300",
  deleted: "border-border bg-muted text-muted-foreground",
  downloaded: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  previewed: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  renamed: "border-border bg-muted text-muted-foreground",
  restored: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  batch_upload: "border-primary/40 bg-primary/10 text-primary",
};

const ACTION_LABEL: Record<string, string> = {
  uploaded: "Stored as original",
  duplicate_detected: "Duplicate detected",
  promoted: "Moved to originals",
  confirmed_duplicate: "Duplicate confirmed",
  deleted: "Removed",
  downloaded: "Downloaded",
  previewed: "Previewed",
  renamed: "Renamed",
  restored: "Restored",
  batch_upload: "Batch upload",
};

export function ActivityView() {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ events: any[] }>("/api/activity");
      setEvents(data.events || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load activity log");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity log</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            A full audit trail of every upload, detection, review and download.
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

      {error && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <section className="dc-panel p-4">
        {loading ? (
          <div className="grid place-items-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center">
            <History className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">No activity recorded yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Uploads and reviews will be listed here.
            </p>
          </div>
        ) : (
          <ol className="space-y-1">
            {events.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-background/40"
              >
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    ACTION_STYLE[e.action] ??
                    "border-border bg-muted text-muted-foreground"
                  }`}
                >
                  {ACTION_LABEL[e.action] ?? e.action.replace(/_/g, " ")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{e.doc_name || "—"}</p>
                  {e.detail && (
                    <p className="truncate text-xs text-muted-foreground">
                      {e.detail}
                    </p>
                  )}
                </div>
                <span
                  className="text-xs text-muted-foreground"
                  title={fmtDate(e.created_at)}
                >
                  {relative(e.created_at)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
