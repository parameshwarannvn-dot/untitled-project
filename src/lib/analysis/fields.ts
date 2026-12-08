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
  "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec";

function parseDate(raw: string): string | null {
  const text = raw.trim().replace(/[.]/g, " ").replace(/\s+/g, " ");
  const dmy = text.match(new RegExp(`(\\d{1,2})[\\s-]+(${MONTHS})[\\s-]+(\\d{4})`, "i"));
  if (dmy) {
    const d = new Date(`${dmy[2]} ${dmy[1]}, ${dmy[3]}`);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const mdy = text.match(new RegExp(`(${MONTHS})[\\s-]+(\\d{1,2}),?[\\s-]+(\\d{4})`, "i"));
  if (mdy) {
    const d = new Date(`${mdy[1]} ${mdy[2]}, ${mdy[3]}`);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const numeric = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (numeric) {
    const d = new Date(`${numeric[1]}-${numeric[2].padStart(2, "0")}-${numeric[3].padStart(2, "0")}`);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const ymd = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (ymd) {
    const d = new Date(`${ymd[3]}-${ymd[2].padStart(2, "0")}-${ymd[1].padStart(2, "0")}`);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return null;
}

const EXPIRY_LABEL = new RegExp(
  `(expir(?:y|ation|es)|valid\\s*(?:upto|until|till)|validity|due\\s*date|last\\s*date)[^\\n:]{0,40}[:\\-]?\\s*([^\\n]{0,40})`,
  "i",
);
const ISSUE_LABEL = new RegExp(
  `(?:date\\s*of\\s*(?:issue|birth)|issued\\s*on|issue\\s*date|born\\s*on)[^\\n:]{0,30}[:\\-]?\\s*([^\\n]{0,40})`,
  "i",
);
const DOCNUM_LABEL = new RegExp(
  `(?:document\\s*(?:no|number|#)|doc\\s*(?:no|number)|reg(?:istration)?\\s*(?:no|number)|certificate\\s*(?:no|number)|serial\\s*no|ref(?:erence)?\\s*(?:no|number)|id\\s*(?:no|number)|roll\\s*(?:no|number))[^\\n:]{0,20}[:\\-]?\\s*((?=[A-Za-z0-9\\-\\/]*\\d)[A-Za-z0-9][A-Za-z0-9\\-\\/]{2,24})`,
  "i",
);
const NAME_LABEL = new RegExp(
  `(?:^|\\n)\\s*(?:name|student\\s*name|candidate\\s*name|applicant\\s*name|employee\\s*name|holder\\s*name|issued\\s*to|belongs\\s*to)[^\\n:]{0,20}[:\\-]\\s*([A-Za-z][A-Za-z.'\\-]*(?: +[A-Za-z][A-Za-z.'\\-]*){0,5})`,
  "i",
);
const TOTAL_MARKS = /(total\s*marks?|maximum\s*marks?|out\\s*of)\s*[:\-]?\s*(\d{2,4})/i;

export function extractFields(text: string, filename: string): DocFields {
  const hay = `${filename} \n ${text}`;
  const docType = detectDocType(text, filename);

  let expiryDate: string | null = null;
  const expMatch = hay.match(EXPIRY_LABEL);
  if (expMatch) {
    const parsed = parseDate(expMatch[1]);
    if (parsed) expiryDate = parsed;
  }
  if (!expiryDate) {
    // Visa / passport style: "valid until 12/2027"
    const until = hay.match(/valid\s*(?:upto|until|till)\s*([^\n]{0,30})/i);
    if (until) expiryDate = parseDate(until[1]);
  }
  if (!expiryDate) {
    const any = hay.match(new RegExp(`\\b(\\d{1,2}[\\s-]+${MONTHS}[\\s-]+\\d{4})\\b`, "i"));
    if (any) expiryDate = parseDate(any[1]);
  }

  let issueDate: string | null = null;
  const issMatch = hay.match(ISSUE_LABEL);
  if (issMatch) issueDate = parseDate(issMatch[1]);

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
    expiryDate,
    issuingAuthority: authority ? authority[2].trim() : null,
    totalMarks: marks ? marks[2] : null,
  };
}

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (isNaN(t)) return null;
  return Math.round((t - Date.now()) / 864e5);
}
