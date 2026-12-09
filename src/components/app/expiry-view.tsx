"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, CalendarClock, Loader2, RefreshCw } from "lucide-react";
import { api, fmtDay } from "@/lib/api-client";

interface Upcoming {
  id: string;
  name: string;
  doc_type: string | null;
  expiry_date: string;
  category: string;
  daysLeft: number;
}

interface Buckets {
  expired: number;
  d7: number;
  d30: number;
  d90: number;
}

export function ExpiryView() {
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [buckets, setBuckets] = useState<Buckets>({ expired: 0, d7: 0, d30: 0, d90: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ upcoming: Upcoming[]; alerts: any[]; buckets?: Buckets }>(
        "/api/expiry",
      );
      setUpcoming(data.upcoming || []);
      setAlerts(data.alerts || []);
      setBuckets(data.buckets || { expired: 0, d7: 0, d30: 0, d90: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load expiry alerts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const expired = upcoming.filter((u) => u.daysLeft < 0);
  const soon = upcoming.filter((u) => u.daysLeft >= 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Expiry alerts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Expiry dates are extracted from document text (labels such as
            &ldquo;valid until&rdquo;, &ldquo;expiry&rdquo; or &ldquo;due date&rdquo;).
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

      {loading ? (
        <div className="grid place-items-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="dc-panel p-4">
              <p className="text-xs text-muted-foreground">Expired</p>
              <p className="mt-2 text-3xl font-semibold text-rose-400">{buckets.expired}</p>
            </div>
            <div className="dc-panel p-4">
              <p className="text-xs text-muted-foreground">Within 7 days</p>
              <p className="mt-2 text-3xl font-semibold text-amber-300">{buckets.d7}</p>
            </div>
            <div className="dc-panel p-4">
              <p className="text-xs text-muted-foreground">Within 30 days</p>
              <p className="mt-2 text-3xl font-semibold text-amber-300">{buckets.d30}</p>
            </div>
            <div className="dc-panel p-4">
              <p className="text-xs text-muted-foreground">Within 90 days</p>
              <p className="mt-2 text-3xl font-semibold">{buckets.d90}</p>
            </div>
            <div className="dc-panel p-4">
              <p className="text-xs text-muted-foreground">Notifications raised</p>
              <p className="mt-2 text-3xl font-semibold">{alerts.length}</p>
            </div>
          </div>

          {upcoming.length === 0 ? (
            <div className="dc-panel p-10 text-center">
              <CalendarClock className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" />
              <p className="text-sm font-medium">No expiry dates detected yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                Upload a document that mentions an expiry or validity date and it
                will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {expired.length > 0 && (
                <section className="dc-panel p-4">
                  <h2 className="mb-3 text-sm font-semibold text-rose-300">
                    Expired
                  </h2>
                  <ExpiryTable rows={expired} />
                </section>
              )}
              {soon.length > 0 && (
                <section className="dc-panel p-4">
                  <h2 className="mb-3 text-sm font-semibold">Upcoming</h2>
                  <ExpiryTable rows={soon} />
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ExpiryTable({ rows }: { rows: Upcoming[] }) {
  return (
    <ul className="divide-y divide-border/50">
      {rows.map((r) => {
        const urgent = r.daysLeft <= 14;
        return (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <BellRing
              className={`h-4 w-4 ${r.daysLeft < 0 ? "text-rose-400" : urgent ? "text-amber-400" : "text-muted-foreground"}`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">
                {r.doc_type || "Unclassified"} · expires {fmtDay(r.expiry_date)}
              </p>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                r.daysLeft < 0
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                  : urgent
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-border bg-muted text-muted-foreground"
              }`}
            >
              {r.daysLeft < 0
                ? `expired ${Math.abs(r.daysLeft)} d ago`
                : `${r.daysLeft} days left`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
