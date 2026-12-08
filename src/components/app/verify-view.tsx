"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { api, fmtDate } from "@/lib/api-client";
import { CategoryBadge, RiskBadge } from "./document-parts";

interface Report {
  riskScore: number;
  level: "low" | "medium" | "high";
  findings: { severity: string; title: string; detail: string }[];
  checks: { name: string; status: string; detail: string }[];
  disclaimer: string;
}

export function VerifyView() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [fields, setFields] = useState<any>(null);
  const [text, setText] = useState("");
  const [docs, setDocs] = useState<any[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);

  const loadDocs = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const data = await api<{ documents: any[] }>("/api/documents?scope=all");
      setDocs(data.documents || []);
    } catch {
      setDocs([]);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  async function verify() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await api<{ report: Report; fields: any; text_sample: string }>(
        "/api/verify",
        { method: "POST", body: form },
      );
      setReport(data.report);
      setFields(data.fields);
      setText(data.text_sample || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          AI Document Verification Center
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Analyses a document for signals of possible manipulation — altered text,
          inconsistent fonts, edited image regions and changed fields.
        </p>
      </header>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
        This centre highlights <b>potential signs</b> of manipulation for a human
        reviewer. It never claims a document is fraudulent or authentic on its
        own.
      </div>

      <section className="dc-panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex-1">
            <span className="sr-only">Choose a document to verify</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setReport(null);
              }}
              className="w-full rounded-xl border border-input bg-background/60 p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary/20 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary hover:border-primary/60"
            />
          </label>
          <button
            onClick={verify}
            disabled={!file || busy}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {busy ? "Analysing…" : "Verify document"}
          </button>
        </div>
        {error && (
          <p className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      {report && (
        <section className="space-y-4">
          <div className="dc-panel flex flex-wrap items-center gap-4 p-4">
            <div
              className={`grid h-16 w-16 place-items-center rounded-2xl text-xl font-bold ${
                report.level === "high"
                  ? "bg-rose-500/15 text-rose-300"
                  : report.level === "medium"
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-emerald-500/15 text-emerald-300"
              }`}
            >
              {report.riskScore}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold">
                Risk score {report.riskScore}/100 ·{" "}
                <span className="capitalize">{report.level}</span>
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {report.disclaimer}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="dc-panel p-4">
              <h3 className="mb-3 text-sm font-semibold">Suspicious elements</h3>
              {report.findings.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> No manipulation signals were
                  detected.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {report.findings.map((f, i) => (
                    <li
                      key={i}
                      className={`rounded-xl border p-3 ${
                        f.severity === "high"
                          ? "border-rose-500/40 bg-rose-500/10"
                          : f.severity === "medium"
                            ? "border-amber-500/40 bg-amber-500/10"
                            : "border-border bg-background/40"
                      }`}
                    >
                      <p className="flex items-center gap-2 text-sm font-medium">
                        <AlertTriangle className="h-4 w-4" />
                        {f.title}
                        <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                          {f.severity}
                        </span>
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {f.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-4">
              <div className="dc-panel p-4">
                <h3 className="mb-3 text-sm font-semibold">Checks performed</h3>
                <ul className="space-y-2">
                  {report.checks.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs">
                      {c.status === "pass" ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-400" />
                      ) : c.status === "warn" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 text-rose-400" />
                      )}
                      <span className="font-medium">{c.name}</span>
                      <span className="text-muted-foreground">— {c.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {fields && Object.values(fields).some(Boolean) && (
                <div className="dc-panel p-4">
                  <h3 className="mb-3 text-sm font-semibold">Extracted fields</h3>
                  <dl className="space-y-1.5 text-xs">
                    {[
                      ["Type", fields.docType],
                      ["Document number", fields.documentNumber],
                      ["Name", fields.personName],
                      ["Issued", fields.issueDate],
                      ["Expires", fields.expiryDate],
                    ]
                      .filter(([, v]) => v)
                      .map(([k, v]) => (
                        <div key={k as string} className="flex gap-2">
                          <dt className="w-24 shrink-0 text-muted-foreground">{k}</dt>
                          <dd className="break-words">{v as string}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              )}
              {text && (
                <div className="dc-panel p-4">
                  <h3 className="mb-3 text-sm font-semibold">Text sample</h3>
                  <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {text}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="dc-panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Documents already in the vault</h2>
          <button
            onClick={loadDocs}
            aria-label="Refresh documents"
            className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:border-primary/60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingDocs ? "animate-spin" : ""}`} />
          </button>
        </div>
        {loadingDocs ? (
          <div className="grid place-items-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            The vault is empty — upload a document first.
          </p>
        ) : (
          <ul className="divide-y divide-border/50">
            {docs.slice(0, 12).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <ShieldAlert className="h-4 w-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(d.created_at)}
                  </p>
                </div>
                <CategoryBadge category={d.category} />
                <RiskBadge score={d.risk_score} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Upload className="h-3.5 w-3.5" /> Upload a document above to analyse its
          manipulation signals on the spot.
        </p>
      </section>
    </div>
  );
}
