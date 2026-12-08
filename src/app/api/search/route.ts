import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { getDb } from "@/lib/server/db";
import { contentTokens, cosineDense, embed, jaccard } from "@/lib/analysis/text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NL_PATTERNS: { test: RegExp; type: string; label: string }[] = [
  { test: /\b(marks?\s*card|transcript|grade\s*card|semester|result|cgpa|sgpa)\b/i, type: "Marks Card / Transcript", label: "marks card" },
  { test: /\b(certificat)\b/i, type: "Certificate", label: "certificate" },
  { test: /\b(id\s*card|identity|aadhaar|passport|pan|licen[cs]e)\b/i, type: "ID Card", label: "ID document" },
  { test: /\b(invoice|receipt|bill)\b/i, type: "Invoice / Receipt", label: "invoice / receipt" },
  { test: /\b(bank|statement)\b/i, type: "Bank Statement", label: "bank statement" },
  { test: /\b(resume|cv|curriculum)\b/i, type: "Resume / CV", label: "resume" },
  { test: /\b(offer\s*letter|employment|salary|joining)\b/i, type: "Employment Letter", label: "employment letter" },
  { test: /\b(expir|expiring|expiry|valid)\b/i, type: null as unknown as string, label: "expiring document" },
];

function scoreDoc(
  doc: {
    id: string;
    name: string;
    doc_type: string | null;
    text: string | null;
    fields: string | null;
    created_at: string;
    category: string;
  },
  query: string,
  semantic: Float64Array,
  typeHint: string | null,
): number {
  const q = query.toLowerCase().trim();
  const name = doc.name.toLowerCase();
  const type = (doc.doc_type || "").toLowerCase();
  const fields = (doc.fields || "").toLowerCase();
  const text = (doc.text || "").toLowerCase();
  let score = 0;

  if (name === q) score += 120;
  if (name.startsWith(q)) score += 60;
  if (name.includes(q)) score += 40;
  for (const token of q.split(/\s+/).filter(Boolean)) {
    if (name.includes(token)) score += 18;
    if (type.includes(token)) score += 14;
    if (fields.includes(token)) score += 10;
    if (text.includes(token)) score += 3;
  }
  if (typeHint && type === typeHint.toLowerCase()) score += 45;
  if (text) {
    score += jaccard(query, doc.text ?? "") * 25;
    score += cosineDense(semantic, embed(doc.text ?? "")) * 30;
  }
  return score;
}

export async function GET(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const url = new URL(request.url);
    const query = (url.searchParams.get("q") || "").trim();
    const typeFilter = url.searchParams.get("type");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const db = getDb();

    const where: string[] = ["status != 'deleted'"];
    const params: (string | number)[] = [];
    if (user.role !== "admin" && user.role !== "staff") {
      where.push("user_id = ?");
      params.push(user.id);
    }
    if (typeFilter) {
      where.push("LOWER(doc_type) LIKE ?");
      params.push(`%${typeFilter.toLowerCase()}%`);
    }

    if (from) {
      where.push("date(created_at) >= date(?)");
      params.push(from);
    }
    if (to) {
      where.push("date(created_at) <= date(?)");
      params.push(to);
    }

    let docs = db
      .prepare(`SELECT id, name, doc_type, text, fields, created_at, category, similarity FROM documents WHERE ${where.join(" AND ")}`)
      .all(...params) as {
      id: string;
      name: string;
      doc_type: string | null;
      text: string | null;
      fields: string | null;
      created_at: string;
      category: string;
      similarity: number | null;
    }[];

    if (!query) {
      return NextResponse.json({
        query,
        interpreted: null,
        results: docs.slice(0, 50),
        total: docs.length,
      });
    }

    // Natural-language interpretation: map phrases to a document type.
    let typeHint: string | null = typeFilter ?? null;
    let interpreted: string | null = null;
    for (const p of NL_PATTERNS) {
      if (p.test.test(query)) {
        interpreted = p.label;
        if (p.type && !typeHint) typeHint = p.type;
        break;
      }
    }
    if (/\bmy\b/i.test(query)) {
      const tokens = contentTokens(query).filter((t) => t !== "my");
      if (tokens.length) {
        const narrowed = docs.filter((d) =>
          tokens.some((t) => `${d.name} ${d.text || ""} ${d.fields || ""}`.toLowerCase().includes(t)),
        );
        if (narrowed.length) docs = narrowed;
      }
    }

    const semantic = embed(query);
    const scored = docs
      .map((d) => ({ d, s: scoreDoc(d, query, semantic, typeHint) }))
      .filter((x) => x.s > 1)
      .sort((a, b) => b.s - a.s)
      .slice(0, 60);

    return NextResponse.json({
      query,
      interpreted,
      results: scored.map((x) => ({ ...x.d, relevance: Math.round(x.s) })),
      total: scored.length,
    });
  } catch (e) {
    return handleError(e);
  }
}
