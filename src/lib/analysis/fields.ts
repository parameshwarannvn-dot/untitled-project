/** Document type recognition, key-field extraction and expiry detection. */

export interface DocFields {
  docType: string;
  documentNumber: string | null;
  personName: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  issuingAuthority: string | null;
  totalMarks: string | null;
}

const TYPE_RULES: { type: string; patterns: RegExp[] }[] = [
  { type: "Marks Card / Transcript", patterns: [/marks\s*(card|statement)/i, /statement\s*of\s*marks/i, /transcript/i, /grade\s*card/i, /semester\s*(result|marks)/i, /cgpa/i, /sgpa/i, /consolidated\s*(marks|statement)/i] },
  { type: "Certificate", patterns: [/certificate\s*of\s*(completion|achievement|participation)/i, /certificate/i, /certified\s*that/i] },
  { type: "ID Card", patterns: [/identity\s*card/i, /\bid\s*card\b/i, /national\s*id/i, /passport/i, /aadhaar/i, /pan\s*card/i, /driver'?s?\s*licen[cs]e/i] },
  { type: "Invoice / Receipt", patterns: [/invoice/i, /receipt/i, /bill\s*no/i, /amount\s*payable/i, /payment\s*receipt/i, /gstin/i] },
  { type: "Utility Bill", patterns: [/electricity\s*bill/i, /water\s*bill/i, /gas\s*bill/i, /telephone\s*bill/i, /utility\s*bill/i, /bill\s*period/i] },
  { type: "Bank Statement", patterns: [/bank\s*statement/i, /account\s*(number|no)/i, /opening\s*balance/i, /closing\s*balance/i, /ifsc/i] },
  { type: "Employment Letter", patterns: [/offer\s*letter/i, /employment\s*letter/i, /appointment\s*letter/i, /salary/i, /designation/i, /date\s*of\s*joining/i] },
  { type: "Resume / CV", patterns: [/curriculum\s*vitae/i, /\bresume\b/i, /work\s*experience/i, /education/i] },
  { type: "Medical Report", patterns: [/medical\s*(report|certificate)/i, /diagnosis/i, /patient/i, /prescription/i] },
  { type: "Lease / Rent Agreement", patterns: [/lease\s*agreement/i, /rent\s*agreement/i, /tenan[ct]/i, /landlord/i] },
  { type: "Tax Document", patterns: [/income\s*tax/i, /form\s*16/i, /pan\b/i, /tds\s*certificate/i, /gst\s*return/i] },
  { type: "Report", patterns: [/annual\s*report/i, /project\s*report/i, /audit\s*report/i] },
];

export function detectDocType(text: string, filename: string): string {
  const hay = `${filename} \n ${text}`;
  let best: { type: string; score: number } | null = null;
  for (const rule of TYPE_RULES) {
    let score = 0;
    for (const p of rule.patterns) {
      const m = hay.match(new RegExp(p.source, p.flags.includes("g") ? "gi" : "i"));
      if (m) score += m.length;
    }
    if (score > 0 && (!best || score > best.score)) best = { type: rule.type, score };
  }
  return best ? best.type : "Unclassified Document";
}

const MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec";

const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Builds an ISO date (YYYY-MM-DD) and rejects impossible calendar dates. */
function makeDate(year: number, monthIndex: number, day: number): string | null {
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || !Number.isFinite(day)) return null;
  if (year < 1900 || year > 2200) return null;
  if (monthIndex < 0 || monthIndex > 11) return null;
  if (day < 1 || day > daysInMonth(year, monthIndex)) return null;
  const iso = `${year.toString().padStart(4, "0")}-${(monthIndex + 1)
    .toString()
    .padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
  // Round-trip check guards against any remaining overflow.
  const d = new Date(`${iso}T00:00:00Z`);
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

function lastDayIso(year: number, monthIndex: number): string | null {
  if (year < 1900 || year > 2200 || monthIndex < 0 || monthIndex > 11) return null;
  return makeDate(year, monthIndex, daysInMonth(year, monthIndex));
}

/** Normalises a raw snippet so the date patterns below are easier to match. */
function normalise(raw: string): string {
  return raw
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/(\d)(st|nd|rd|th)\b/gi, "$1")
    .replace(/[.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses the first recognisable date in a snippet. Supports ISO, day-month-name,
 * month-day-name, month-name-year, numeric day/month/year (with US month/day
 * disambiguation when unambiguous) and month/year. Returns YYYY-MM-DD or null.
 */
export function parseDateValue(raw: string): string | null {
  const text = normalise(raw);
  if (!text) return null;

  // 1. ISO: 2027-12-31 / 2027/12/31
  let m = text.match(/\b(19|20|21)(\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (m) {
    const year = Number(`${m[1]}${m[2]}`);
    const month = Number(m[3]);
    const day = Number(m[4]);
    // A full ISO-shaped date that is impossible (e.g. 2027-02-31) must not be
    // re-interpreted as a month/year, so return directly.
    return makeDate(year, month - 1, day);
  }

  // 2. Day Month Year: 31 Dec 2027 / 31 December, 2027
  m = text.match(
    new RegExp(`\\b(\\d{1,2})[\\s-]+(${MONTHS})[\\s,-]+(\\d{4})\\b`, "i"),
  );
  if (m) {
    const iso = makeDate(Number(m[3]), MONTH_INDEX[m[2].toLowerCase()], Number(m[1]));
    if (iso) return iso;
  }

  // 3. Month Day Year: Dec 31, 2027 / December 31 2027
  m = text.match(
    new RegExp(`\\b(${MONTHS})[\\s-]+(\\d{1,2})[\\s,-]+(\\d{4})\\b`, "i"),
  );
  if (m) {
    const iso = makeDate(Number(m[3]), MONTH_INDEX[m[1].toLowerCase()], Number(m[2]));
    if (iso) return iso;
  }

  // 4. Month Year: Dec 2027 (treated as the last day of that month)
  m = text.match(new RegExp(`\\b(${MONTHS})[\\s,-]+(\\d{4})\\b`, "i"));
  if (m) {
    return lastDayIso(Number(m[2]), MONTH_INDEX[m[1].toLowerCase()]);
  }

  // 5. Numeric with three parts: 31/12/2027 or 12/31/2027
  m = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = Number(m[3]);
    if (a > 12) return makeDate(year, b - 1, a); // day/month/year
    if (b > 12) return makeDate(year, a - 1, b); // month/day/year
    // Ambiguous: prefer day/month/year (common on documents outside the US).
    return makeDate(year, b - 1, a) ?? makeDate(year, a - 1, b);
  }

  // 6. Month/Year: 12/2027 or 2027/12
  m = text.match(/\b(\d{1,2})[-/](\d{4})\b/);
  if (m) return lastDayIso(Number(m[2]), Number(m[1]) - 1);
  m = text.match(/\b(\d{4})[-/](\d{1,2})\b/);
  if (m) return lastDayIso(Number(m[1]), Number(m[2]) - 1);

  return null;
}

const EXPIRY_LABEL = new RegExp(
  [
    "date\\s*of\\s*expir(?:y|ation)",
    "expir(?:y|ation|es|ing)\\s*(?:date)?",
    "exp\\s*date",
    "valid\\s*(?:upto|up\\s*to|until|till|through|thru|to)",
    "validity\\s*(?:date|upto|until)?",
    "good\\s*(?:until|till|thru|through)",
    "best\\s*before",
    "renew(?:al)?\\s*(?:by|date)",
    "due\\s*date",
    "last\\s*date",
  ].join("|"),
  "gi",
);

const ISSUE_LABEL = new RegExp(
  [
    "date\\s*of\\s*issue",
    "issue\\s*date",
    "issued\\s*(?:on|at|date)",
    "date\\s*of\\s*birth",
    "birth\\s*date",
    "born\\s*on",
    "valid\\s*from",
    "valid\\s*since",
    "date\\s*of\\s*joining",
  ].join("|"),
  "gi",
);

const DOCNUM_LABEL = new RegExp(
  `(?:document\\s*(?:no|number|#)|doc\\s*(?:no|number)|reg(?:istration)?\\s*(?:no|number)|certificate\\s*(?:no|number)|serial\\s*no|ref(?:erence)?\\s*(?:no|number)|id\\s*(?:no|number)|roll\\s*(?:no|number))[^\\n:]{0,20}[:\\-]?\\s*((?=[A-Za-z0-9\\-\\/]*\\d)[A-Za-z0-9][A-Za-z0-9\\-\\/]{2,24})`,
  "i",
);
const NAME_LABEL = new RegExp(
  `(?:^|\\n)\\s*(?:name|student\\s*name|candidate\\s*name|applicant\\s*name|employee\\s*name|holder\\s*name|issued\\s*to|belongs\\s*to)[^\\n:]{0,20}[:\\-]\\s*([A-Za-z][A-Za-z.'\\-]*(?: +[A-Za-z][A-Za-z.'\\-]*){0,5})`,
  "i",
);
const TOTAL_MARKS = /(total\s*marks?|maximum\s*marks?|out\s*of)\s*[:\-]?\s*(\d{2,4})/i;

/**
 * Finds the first date that follows any label match on the same line. The
 * label itself is never parsed as a date (the old implementation did exactly
 * that and therefore almost never found an expiry date).
 */
function firstDateAfterLabels(text: string, label: RegExp): string | null {
  label.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = label.exec(text)) !== null) {
    const from = match.index + match[0].length;
    const lineEnd = text.indexOf("\n", from);
    const window = text.slice(from, lineEnd === -1 ? from + 80 : Math.min(lineEnd, from + 80));
    const parsed = parseDateValue(window);
    if (parsed) return parsed;
  }
  return null;
}

/** Extracts only dates that are explicitly labelled as an expiry. */
export function extractExpiryDate(text: string): string | null {
  if (!text) return null;
  return firstDateAfterLabels(text, EXPIRY_LABEL);
}

/** Extracts a labelled issue date (used to avoid confusing it with expiry). */
export function extractIssueDate(text: string): string | null {
  if (!text) return null;
  return firstDateAfterLabels(text, ISSUE_LABEL);
}

export function extractFields(text: string, filename: string): DocFields {
  const hay = `${filename} \n ${text}`;
  const docType = detectDocType(text, filename);

  const expiryDate = extractExpiryDate(hay);
  const issueDate = extractIssueDate(hay);

  let documentNumber: string | null = null;
  const numMatch = hay.match(DOCNUM_LABEL);
  if (numMatch) documentNumber = numMatch[1].trim();

  let personName: string | null = null;
  const nameMatch = hay.match(NAME_LABEL);
  if (nameMatch) {
    personName = nameMatch[1].trim().replace(/\s+/g, " ").slice(0, 60);
  }

  const authority = hay.match(
    /(issued\s+by|issued\s+at|from)\s*[:\-]?\s*([A-Za-z][^\n]{3,60})/i,
  );

  const marks = hay.match(TOTAL_MARKS);

  return {
    docType,
    documentNumber,
    personName,
    issueDate,
    expiryDate: expiryDate && expiryDate !== issueDate ? expiryDate : null,
    issuingAuthority: authority ? authority[2].trim() : null,
    totalMarks: marks ? marks[2] : null,
  };
}

/** Whole-day difference between today (UTC) and an ISO date. Negative = past. */
export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (isNaN(target)) return null;
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / 864e5);
}

/** Buckets an expiry date for the dashboard: expired, 7, 30, 90 or later. */
export function expiryBucket(iso: string | null): "expired" | "7" | "30" | "90" | "later" | null {
  const days = daysUntil(iso);
  if (days === null) return null;
  if (days < 0) return "expired";
  if (days <= 7) return "7";
  if (days <= 30) return "30";
  if (days <= 90) return "90";
  return "later";
}
