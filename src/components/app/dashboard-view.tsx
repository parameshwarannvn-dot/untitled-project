"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Copy,
  FileCheck2,
  FileStack,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
import { api, fmtDate, fmtSize, relative } from "@/lib/api-client";
import { CategoryBadge, RiskBadge } from "./document-parts";

const COLORS = ["#60a5fa", "#22d3ee", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#f472b6"];

export function DashboardView() {
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api("/api/stats");
      setStats(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load statistics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !stats) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <div className="text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">
            Loading your vault analytics…
          </p>
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="dc-panel p-6">
        <h2 className="text-lg font-semibold">Could not load the dashboard</h2>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <button
          onClick={load}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  const cards = [
    {
      label: "Total documents",
      value: stats.total,
      icon: FileStack,
      color: "text-primary",
      href: "/originals",
      hint: `${stats.comparisons} duplicate link${stats.comparisons === 1 ? "" : "s"} found`,
    },
    {
      label: "Original documents",
      value: stats.originals,
      icon: FileCheck2,
      color: "text-emerald-400",
      href: "/originals",
      hint: "Registered unique files",
    },
    {
      label: "Duplicates caught",
      value: stats.duplicates,
      icon: Copy,
      color: "text-rose-400",
      href: "/duplicates",
      hint: `${stats.similar} similar · ${stats.review} awaiting review`,
    },
    {
      label: "Suspicious documents",
      value: stats.suspicious,
      icon: ShieldAlert,
      color: "text-amber-400",
      href: "/verify",
      hint: "Risk score 55 or higher",
    },
  ];

  const pieData = [
    { name: "Originals", value: stats.originals },
    { name: "Duplicates", value: stats.duplicates },
    { name: "Similar", value: stats.similar },
    { name: "Review", value: stats.review },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every upload is hashed, OCR-scanned and compared with the whole vault.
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="dc-panel dc-hover group p-4"
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <c.icon className={`h-4 w-4 ${c.color}`} />
              {c.label}
            </div>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{c.value}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              {c.hint}
              <ArrowRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
            </p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="dc-panel p-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Uploads over time</h2>
            <span className="text-xs text-muted-foreground">
              Originals vs duplicates
            </span>
          </div>
          {stats.daily.length === 0 ? (
            <div className="grid h-56 place-items-center text-sm text-muted-foreground">
              No uploads yet — your activity chart will appear here.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.daily}>
                  <defs>
                    <linearGradient id="gOrig" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#60a5fa" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gDup" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#fb7185" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#fb7185" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 5" stroke="#243049" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: "#8793b0", fontSize: 11 }}
                    axisLine={{ stroke: "#243049" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#8793b0", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#111827",
                      border: "1px solid #2b3858",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="originals"
                    stroke="#60a5fa"
                    fill="url(#gOrig)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="duplicates"
                    stroke="#fb7185"
                    fill="url(#gDup)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="dc-panel p-4">
          <h2 className="mb-4 text-sm font-semibold">Vault composition</h2>
          {pieData.length === 0 ? (
            <div className="grid h-56 place-items-center text-sm text-muted-foreground">
              Nothing stored yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {pieData.map((d, i) => (
                      <Cell key={d.name} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "#111827",
                      border: "1px solid #2b3858",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {pieData.map((d, i) => (
              <div key={d.name} className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                <span className="text-muted-foreground">{d.name}</span>
                <span className="ml-auto font-medium">{d.value}</span>
              </div>
            ))}
            <div className="col-span-2 mt-1 flex items-center gap-2 border-t border-border/60 pt-2">
              <HardDrive className="h-3.5 w-3.5 text-cyan-300" />
              <span className="text-muted-foreground">Storage used</span>
              <span className="ml-auto font-medium">{fmtSize(stats.storage)}</span>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section className="dc-panel p-4">
          <h2 className="mb-4 text-sm font-semibold">Documents by type</h2>
          {stats.byType.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Types are recognised automatically after the first upload.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byType} layout="vertical">
                  <CartesianGrid strokeDasharray="3 5" stroke="#243049" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: "#8793b0", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="type"
                    width={120}
                    tick={{ fill: "#8793b0", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#111827",
                      border: "1px solid #2b3858",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#22d3ee" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="dc-panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recently uploaded</h2>
            <Link href="/originals" className="text-xs text-primary hover:underline">
              View all
            </Link>
          </div>
          {stats.recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing uploaded yet. Scan or upload a document to begin.
            </p>
          ) : (
            <ul className="divide-y divide-border/50">
              {stats.recent.map((d: any) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.doc_type || "Unclassified"} · {fmtSize(d.size)} ·{" "}
                      {relative(d.created_at)}
                    </p>
                  </div>
                  <CategoryBadge category={d.category} />
                  <RiskBadge score={d.risk_score} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-xs text-muted-foreground">
        Last refreshed {fmtDate(new Date().toISOString())}. Statistics are computed
        live from the vault database — no placeholder data is used.
      </p>
    </div>
  );
}
