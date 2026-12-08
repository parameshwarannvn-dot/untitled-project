"use client";

export interface ApiError extends Error {
  status?: number;
}

export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    ...init,
    headers:
      init?.body instanceof FormData
        ? init?.headers
        : { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    const err: ApiError = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export function fmtSize(bytes: number) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

export function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function fmtDay(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function relative(iso?: string | null) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const diff = Math.round((Date.now() - t) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} d ago`;
  return fmtDay(iso);
}

export const CATEGORY_STYLES: Record<string, string> = {
  "Exact Duplicate": "border-rose-500/40 bg-rose-500/10 text-rose-300",
  "Likely Duplicate": "border-orange-500/40 bg-orange-500/10 text-orange-300",
  "Similar Document": "border-amber-500/40 bg-amber-500/10 text-amber-300",
  "No Match Found": "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  "Requires Manual Review": "border-sky-500/40 bg-sky-500/10 text-sky-300",
  original: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
};

export const CATEGORY_COLORS: Record<string, string> = {
  "Exact Duplicate": "#fb7185",
  "Likely Duplicate": "#fb923c",
  "Similar Document": "#fbbf24",
  "No Match Found": "#34d399",
  "Requires Manual Review": "#38bdf8",
  original: "#34d399",
};
