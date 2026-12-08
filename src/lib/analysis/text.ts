/**
 * Text-similarity toolkit: TF-IDF cosine, token Jaccard, sequence matching and
 * a compact deterministic embedding (hashed n-gram projection) used as the
 * semantic channel. The embedding is computed locally so the system works
 * offline and never returns a fabricated score.
 */

export function tokenize(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

const STOP = new Set([
  "the","a","an","and","or","of","to","in","for","on","with","is","are","was",
  "were","be","been","this","that","at","by","as","it","from","has","have",
  "no","not","we","you","he","she","they","i","s","t","will","shall","may",
]);

export function contentTokens(text: string): string[] {
  return tokenize(text).filter((t) => !STOP.has(t));
}

export function jaccard(a: string, b: string): number {
  const A = new Set(contentTokens(a));
  const B = new Set(contentTokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => {
    if (B.has(w)) inter++;
  });
  return inter / (A.size + B.size - inter);
}

/** TF-IDF vectors over the whole corpus, then cosine similarity. */
export function tfidfMatrix(docs: string[]): { vectors: Map<string, number>[]; idf: Map<string, number> } {
  const tokenLists = docs.map((d) => contentTokens(d));
  const df = new Map<string, number>();
  for (const list of tokenLists) {
    const seen = new Set(list);
    for (const t of seen) df.set(t, (df.get(t) || 0) + 1);
  }
  const idf = new Map<string, number>();
  for (const [term, count] of df) {
    idf.set(term, Math.log((docs.length + 1) / (count + 0.5)));
  }
  const vectors = tokenLists.map((list) => {
    const tf = new Map<string, number>();
    for (const t of list) tf.set(t, (tf.get(t) || 0) + 1);
    const vec = new Map<string, number>();
    let norm = 0;
    for (const [term, count] of tf) {
      const w = (1 + Math.log(count)) * (idf.get(term) || 0);
      vec.set(term, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [term, w] of vec) vec.set(term, w / norm);
    return vec;
  });
  return { vectors, idf };
}

export function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const [term, w] of small) {
    const other = large.get(term);
    if (other) dot += w * other;
  }
  return Math.max(0, Math.min(1, dot));
}

/**
 * Compact semantic embedding: hashed character 3-gram + word projection into a
 * fixed-width vector. Words that appear in different forms but share context
 * still produce overlapping vectors, so paraphrases score above pure keyword
 * overlap while staying fully deterministic and offline.
 */
export const EMBED_DIM = 256;

export function embed(text: string): Float64Array {
  const vec = new Float64Array(EMBED_DIM);
  const grams: string[] = [];
  const tokens = tokenize(text);
  for (const t of tokens) {
    const padded = `^${t}$`;
    for (let i = 0; i < padded.length - 2; i++) grams.push(padded.slice(i, i + 3));
  }
  for (const g of grams) {
    let h = 2166136261;
    for (let i = 0; i < g.length; i++) {
      h ^= g.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % EMBED_DIM;
    const sign = (h >> 31) & 1 ? -1 : 1;
    vec[idx] += sign;
  }
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBED_DIM; i++) vec[i] /= norm;
  return vec;
}

export function cosineDense(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

/**
 * IDF-weighted overlap: rare words (document numbers, names, dates) count for
 * far more than generic words such as "name" or "date". This is what stops two
 * unrelated forms that share a layout from looking like duplicates.
 */
export function idfOverlap(
  a: string,
  b: string,
  idf: Map<string, number>,
): number {
  const A = new Set(contentTokens(a));
  const B = new Set(contentTokens(b));
  if (!A.size || !B.size) return 0;
  let shared = 0;
  let union = 0;
  const all = new Set([...A, ...B]);
  for (const term of all) {
    const w = idf.get(term) ?? 1;
    union += w;
    if (A.has(term) && B.has(term)) shared += w;
  }
  return union ? shared / union : 0;
}

/**
 * IDF-weighted semantic embedding: a token's character 3-grams are projected
 * into a fixed vector and weighted by how rare the token is in the corpus.
 * Two documents about different subjects share few rare tokens, so their
 * semantic vectors barely align, while a paraphrase of the same document does.
 */
export function weightedEmbed(
  text: string,
  idf: Map<string, number>,
): Float64Array {
  const vec = new Float64Array(EMBED_DIM);
  for (const token of contentTokens(text)) {
    const w = idf.get(token) ?? 1;
    const padded = `^${token}$`;
    for (let i = 0; i < padded.length - 2; i++) {
      const g = padded.slice(i, i + 3);
      let h = 2166136261;
      for (let k = 0; k < g.length; k++) {
        h ^= g.charCodeAt(k);
        h = Math.imul(h, 16777619);
      }
      const idx = Math.abs(h) % EMBED_DIM;
      const sign = (h >> 31) & 1 ? -1 : 1;
      vec[idx] += sign * w;
    }
  }
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBED_DIM; i++) vec[i] /= norm;
  return vec;
}

/** Longest common subsequence ratio over word sequences (order-sensitive). */export function lcsRatio(a: string, b: string): number {
  const A = tokenize(a);
  const B = tokenize(b);
  if (!A.length || !B.length) return 0;
  const dp = new Uint32Array(B.length + 1);
  for (let i = 1; i <= A.length; i++) {
    let prev = 0;
    for (let j = 1; j <= B.length; j++) {
      const temp = dp[j];
      if (A[i - 1] === B[j - 1]) dp[j] = prev + 1;
      else dp[j] = Math.max(dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[B.length] / Math.max(A.length, B.length);
}

/** Word-level diff between two texts (used for version comparison). */
export interface DiffSegment {
  type: "same" | "added" | "removed";
  text: string;
}

export function diffWords(oldText: string, newText: string): DiffSegment[] {
  const A = tokenize(oldText);
  const B = tokenize(newText);
  const n = A.length;
  const m = B.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        A[i] === B[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  const push = (type: DiffSegment["type"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) last.text += " " + text;
    else out.push({ type, text });
  };
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      push("same", A[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push("removed", A[i]);
      i++;
    } else {
      push("added", B[j]);
      j++;
    }
  }
  while (i < n) push("removed", A[i++]);
  while (j < m) push("added", B[j++]);
  return out;
}
