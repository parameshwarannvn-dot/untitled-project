export const colors = {
  bg: "#05070f",
  surface: "#0b1120",
  surfaceAlt: "#111a2e",
  border: "#1e2b45",
  borderSoft: "#16223a",
  primary: "#3b82f6",
  primarySoft: "#1d4ed8",
  text: "#e6edf7",
  muted: "#8ea3c4",
  faint: "#5f7396",
  success: "#34d399",
  warning: "#fbbf24",
  danger: "#fb7185",
  orange: "#fb923c",
  sky: "#38bdf8",
};

export const categoryColor = (category?: string | null): string => {
  switch (category) {
    case "Exact Duplicate":
      return colors.danger;
    case "Likely Duplicate":
      return colors.orange;
    case "Similar Document":
      return colors.warning;
    case "No Match Found":
      return colors.success;
    case "Requires Manual Review":
      return colors.sky;
    case "original":
      return colors.success;
    default:
      return colors.muted;
  }
};

export function fmtSize(bytes?: number | null): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

export function fmtDay(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function relative(iso?: string | null): string {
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
