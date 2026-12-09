import {
  contentTokens,
  cosine,
  cosineDense,
  diffWords,
  idfOverlap,
  jaccard,
  lcsRatio,
  tfidfMatrix,
  weightedEmbed,
  type DiffSegment,
} from "./text";
import { phashSimilarity } from "./hash";

export type DuplicateCategory =
  | "Exact Duplicate"
  | "Likely Duplicate"
  | "Similar Document"
  | "No Match Found"
  | "Requires Manual Review";

export interface Candidate {
  id: string;
  name: string;
  sha256: string;
  phash: string | null;
  text: string | null;
  doc_type: string | null;
  created_at: string;
}

export interface ComparisonBreakdown {
  sha256: number;
  perceptual: number;
  textTfidf: number;
  textJaccard: number;
  semantic: number;
  order: number;
  final: number;
}

export interface MatchResult {
  candidate: Candidate;
  category: DuplicateCategory;
  similarity: number;
  reason: string;
  breakdown: ComparisonBreakdown;
}

export interface DetectionOutcome {
  category: DuplicateCategory;
  similarity: number;
  matchId: string | null;
  matchName: string | null;
  reason: string;
  breakdown: ComparisonBreakdown | null;
  /** True when the match looks like the same document with changed fields. */
  isVersionCandidate: boolean;
  versionDiff: DiffSegment[] | null;
  comparedCount: number;
  runnersUp: { id: string; name: string; similarity: number; category: DuplicateCategory }[];
}

const EXACT = 1;
const LIKELY = 0.82;
const SIMILAR = 0.55;
const REVIEW = 0.35;

/**
 * Compares an incoming document against the ENTIRE stored collection using
 * multiple independent signals. Returns a category plus a human-readable
 * reason. The system never auto-declares a document authentic — an identical
 * hash still requires the reviewer to confirm the duplicate.
 */
export function detectDuplicate(
  incoming: { sha256: string; phash: string | null; text: string },
  candidates: Candidate[],
): DetectionOutcome {
  const comparedCount = candidates.length;
  const empty: ComparisonBreakdown = {
    sha256: 0,
    perceptual: 0,
    textTfidf: 0,
    textJaccard: 0,
    semantic: 0,
    order: 0,
    final: 0,
  };

  if (!comparedCount) {
    return {
      category: "No Match Found",
      similarity: 0,
      matchId: null,
      matchName: null,
      reason: "This is the first document in the vault — no comparison was possible.",
      breakdown: null,
      isVersionCandidate: false,
      versionDiff: null,
      comparedCount,
      runnersUp: [],
    };
  }

  const docs = candidates.map((c) => c.text || "");
  const { vectors, idf } = tfidfMatrix([incoming.text, ...docs]);
  const incomingVector = vectors[0];
  const incomingEmbed = weightedEmbed(incoming.text, idf);
  const incomingTokenCount = contentTokens(incoming.text).length;

  const scored = candidates.map((c, idx) => {
    const candidateText = c.text || "";
    const sha = c.sha256 === incoming.sha256 ? EXACT : 0;
    const ph = incoming.phash && c.phash ? phashSimilarity(incoming.phash, c.phash) : 0;
    const tfidf = cosine(incomingVector, vectors[idx + 1]);
    const jac = jaccard(incoming.text, candidateText);
    const rare = idfOverlap(incoming.text, candidateText, idf);
    const sem = cosineDense(incomingEmbed, weightedEmbed(candidateText, idf));
    const ord = lcsRatio(incoming.text, candidateText);

    let final: number;
    if (sha === EXACT) {
      final = 1;
    } else {
      // Content evidence dominates. The IDF-weighted overlap and the
      // IDF-weighted semantic vector are what separate "same document" from
      // "different document that happens to use the same layout".
      const textSignal =
        0.3 * tfidf + 0.3 * rare + 0.24 * sem + 0.16 * ord;
      const contentSupport = Math.max(tfidf, rare);
      // A perceptual hash alone is weak evidence: two unrelated forms can share
      // a layout. It only reinforces the score when the text already agrees.
      const visualSignal = contentSupport > 0.2 ? ph : ph * 0.25;
      final = 0.72 * textSignal + 0.28 * visualSignal;
      if (contentSupport < 0.25) final = Math.min(final, 0.5);
      // Identical (or near-identical) extracted text is a duplicate even when
      // the bytes differ because the file was re-saved, re-encoded or renamed.
      if (tfidf >= 0.93 && rare >= 0.85 && ord >= 0.9) {
        final = Math.max(final, 0.9);
      } else if (ord >= 0.88 && jac >= 0.7) {
        // Same wording in almost the same order with most keywords shared:
        // a lightly edited copy rather than an unrelated look-alike.
        final = Math.max(final, 0.58);
      }
      // Very short snippets (a few words) produce unreliable text similarity,
      // so they can only be "similar" on strong visual evidence, never a
      // confident duplicate without an exact hash.
      if (incomingTokenCount < 8 && ph < 0.95) final = Math.min(final, 0.45);
      final = Math.max(0, Math.min(0.99, final));
    }
    return {
      candidate: c,
      breakdown: {
        sha256: sha,
        perceptual: ph,
        textTfidf: tfidf,
        textJaccard: jac,
        semantic: sem,
        order: ord,
        final,
      } as ComparisonBreakdown,
      final,
    };
  });

  scored.sort((a, b) => b.final - a.final);
  const top = scored[0];

  const reasons: string[] = [];
  const b = top.breakdown;
  if (b.sha256 === EXACT) {
    reasons.push("Identical SHA-256 checksum — byte-for-byte the same file.");
  }
  if (b.perceptual >= 0.85) {
    reasons.push(`Perceptual image hash ${(b.perceptual * 100).toFixed(0)}% — same page layout after resizing, compression or rescanning.`);
  }
  if (b.textTfidf >= 0.5) {
    reasons.push(`TF-IDF cosine ${(b.textTfidf * 100).toFixed(0)}% on extracted text.`);
  }
  if (b.semantic >= 0.5) {
    reasons.push(`Semantic embedding similarity ${(b.semantic * 100).toFixed(0)}%.`);
  }
  if (b.textJaccard >= 0.4) {
    reasons.push(`Keyword overlap ${(b.textJaccard * 100).toFixed(0)}%.`);
  }
  if (reasons.length === 0) {
    reasons.push("No strong content or visual overlap with any stored document.");
  }

  let category: DuplicateCategory;
  if (b.sha256 === EXACT) category = "Exact Duplicate";
  else if (top.final >= LIKELY) category = "Likely Duplicate";
  else if (top.final >= SIMILAR) category = "Similar Document";
  else if (top.final >= REVIEW) category = "Requires Manual Review";
  else category = "No Match Found";

  // Same document number but different content => newer version of an existing file.
  let isVersionCandidate = false;
  let versionDiff: DiffSegment[] | null = null;
  if (
    category === "Similar Document" ||
    category === "Likely Duplicate" ||
    category === "Requires Manual Review"
  ) {
    const rareOverlap = idfOverlap(incoming.text, top.candidate.text || "", idf);
    if (rareOverlap > 0.45 && b.order > 0.6) {
      isVersionCandidate = true;
      versionDiff = diffWords(top.candidate.text || "", incoming.text);
      reasons.push(
        `${(rareOverlap * 100).toFixed(0)}% of the distinctive terms match an existing document — treated as a possible updated version.`,
      );
    }
  }

  const runnersUp = scored
    .slice(1, 4)
    .filter((s) => s.final >= REVIEW)
    .map((s) => ({
      id: s.candidate.id,
      name: s.candidate.name,
      similarity: s.final,
      category:
        s.final >= LIKELY
          ? ("Likely Duplicate" as DuplicateCategory)
          : s.final >= SIMILAR
            ? ("Similar Document" as DuplicateCategory)
            : ("Requires Manual Review" as DuplicateCategory),
    }));

  // A "No Match Found" result must not expose or link a closest candidate as
  // though it were a match.
  const isMatch = category !== "No Match Found";

  return {
    category,
    similarity: isMatch ? top.final : 0,
    matchId: isMatch ? top.candidate.id : null,
    matchName: isMatch ? top.candidate.name : null,
    reason: reasons.join(" "),
    breakdown: b,
    isVersionCandidate,
    versionDiff,
    comparedCount,
    runnersUp,
  };
}

/**
 * Risk assessment for the verification centre. These are *signals of possible
 * manipulation* — they never assert that a document is fraudulent.
 */
export interface RiskFinding {
  severity: "low" | "medium" | "high";
  title: string;
  detail: string;
}

export interface VerificationReport {
  riskScore: number;
  level: "low" | "medium" | "high";
  findings: RiskFinding[];
  checks: { name: string; status: "pass" | "warn" | "fail"; detail: string }[];
  disclaimer: string;
}

export function assessRisk(input: {
  elaScore: number;
  elaRegion: { x: number; y: number; w: number; h: number } | null;
  fonts: string[];
  duplicateOf: { name: string; similarity: number } | null;
  diff: DiffSegment[] | null;
  textLength: number;
  imageSize: { width: number; height: number } | null;
}): VerificationReport {
  const findings: RiskFinding[] = [];
  const checks: VerificationReport["checks"] = [];

  // 1. Compression / editing inconsistency
  if (input.elaScore > 0.25) {
    const region = input.elaRegion
      ? ` Most inconsistent block at (${input.elaRegion.x}, ${input.elaRegion.y}).`
      : "";
    findings.push({
      severity: input.elaScore > 0.55 ? "high" : "medium",
      title: "Uneven compression signature",
      detail: `Parts of this file recompress differently from the rest, which is often seen in edited or composited regions.${region}`,
    });
    checks.push({
      name: "Compression consistency",
      status: "warn",
      detail: `inconsistency index ${(input.elaScore * 100).toFixed(0)}/100`,
    });
  } else {
    checks.push({
      name: "Compression consistency",
      status: "pass",
      detail: "uniform across the document",
    });
  }

  // 2. Font consistency (PDF only)
  if (input.fonts.length > 0) {
    const unique = Array.from(new Set(input.fonts));
    if (unique.length > 4) {
      findings.push({
        severity: unique.length > 8 ? "high" : "medium",
        title: "Inconsistent fonts",
        detail: `${unique.length} different fonts detected in the document body. Multi-font documents are normal, but a sudden mix inside one section can indicate pasted or re-typed content.`,
      });
      checks.push({
        name: "Font consistency",
        status: "warn",
        detail: `${unique.length} distinct fonts`,
      });
    } else {
      checks.push({
        name: "Font consistency",
        status: "pass",
        detail: `${unique.length} distinct font${unique.length === 1 ? "" : "s"}`,
      });
    }
  } else {
    checks.push({
      name: "Font consistency",
      status: "pass",
      detail: "not applicable to this format",
    });
  }

  // 3. Changed fields versus a matched document
  if (input.diff) {
    const added = input.diff.filter((d) => d.type === "added").map((d) => d.text);
    const removed = input.diff.filter((d) => d.type === "removed").map((d) => d.text);
    if (added.length || removed.length) {
      findings.push({
        severity: removed.length > 12 ? "high" : "medium",
        title: "Changed content versus stored version",
        detail: `${added.length} added and ${removed.length} removed text segment${added.length + removed.length === 1 ? "" : "s"} compared with the matched document. Words like ${Array.from(new Set([...added, ...removed])).slice(0, 12).join(", ") || "various"} were altered.`,
      });
      checks.push({
        name: "Content drift",
        status: "warn",
        detail: `${added.length + removed.length} changed segments`,
      });
    } else {
      checks.push({ name: "Content drift", status: "pass", detail: "no textual differences" });
    }
  }

  // 4. Duplicate of an existing document
  if (input.duplicateOf && input.duplicateOf.similarity >= 0.9) {
    findings.push({
      severity: "high",
      title: "Substantially matches a stored document",
      detail: `This file overlaps ${(input.duplicateOf.similarity * 100).toFixed(0)}% with “${input.duplicateOf.name}”. A duplicate does not by itself mean forgery, but the file should be confirmed as an original before it is trusted.`,
    });
    checks.push({
      name: "Duplicate match",
      status: "warn",
      detail: `${(input.duplicateOf.similarity * 100).toFixed(0)}% match`,
    });
  }

  // 5. Very little extractable content
  if (input.textLength < 40) {
    findings.push({
      severity: "medium",
      title: "Little readable text",
      detail: "Almost no text could be extracted, so content-level checks are limited. A manual review is recommended.",
    });
    checks.push({
      name: "Text extractability",
      status: "warn",
      detail: `${input.textLength} characters extracted`,
    });
  } else {
    checks.push({
      name: "Text extractability",
      status: "pass",
      detail: `${input.textLength} characters extracted`,
    });
  }

  if (input.imageSize && input.imageSize.width < 400 && input.imageSize.height < 400) {
    findings.push({
      severity: "low",
      title: "Low image resolution",
      detail: `Image is ${input.imageSize.width}×${input.imageSize.height}px. Low resolution makes edited regions harder to detect reliably.`,
    });
  }

  const weights = { low: 0.2, medium: 0.55, high: 0.9 };
  const riskScore = findings.length
    ? Math.min(
        100,
        Math.round(
          (findings.reduce((acc, f) => acc + weights[f.severity], 0) / Math.max(3, findings.length)) *
            100,
        ),
      )
    : 0;

  const level: VerificationReport["level"] =
    riskScore >= 55 ? "high" : riskScore >= 25 ? "medium" : "low";

  return {
    riskScore,
    level,
    findings,
    checks,
    disclaimer:
      "This report highlights signals that may indicate a document was altered. It is an automated heuristic aid for reviewers, not a guarantee of authenticity or fraud.",
  };
}
