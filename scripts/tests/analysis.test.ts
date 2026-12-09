import { describe, expect, it } from "bun:test";
import {
  daysUntil,
  expiryBucket,
  extractExpiryDate,
  extractFields,
  parseDateValue,
} from "../../src/lib/analysis/fields";
import { detectDuplicate, type Candidate } from "../../src/lib/analysis/detect";

describe("parseDateValue", () => {
  const cases: [string, string | null][] = [
    ["31 Dec 2027", "2027-12-31"],
    ["31 December 2027", "2027-12-31"],
    ["December 31, 2027", "2027-12-31"],
    ["2027-12-31", "2027-12-31"],
    ["2027/12/31", "2027-12-31"],
    ["31/12/2027", "2027-12-31"],
    ["12/31/2027", "2027-12-31"],
    ["12/2027", "2027-12-31"],
    ["2027/12", "2027-12-31"],
    ["1st March 2028", "2028-03-01"],
    ["31/02/2027", null],
    ["2027-02-31", null],
    ["31/13/2027", null],
    ["not a date", null],
  ];
  for (const [input, expected] of cases) {
    it(`parses ${JSON.stringify(input)}`, () => {
      expect(parseDateValue(input)).toBe(expected);
    });
  }
});

describe("extractExpiryDate", () => {
  it("reads the date after an Expiry Date label", () => {
    expect(extractExpiryDate("Expiry Date: 12/31/2027")).toBe("2027-12-31");
  });
  it("reads Valid Until with a month name", () => {
    expect(extractExpiryDate("Valid Until 31 Dec 2027")).toBe("2027-12-31");
  });
  it("reads Date of Expiry with month/year", () => {
    expect(extractExpiryDate("Date of Expiry: 05/2027")).toBe("2027-05-31");
  });
  it("reads validity", () => {
    expect(extractExpiryDate("Validity: 30 June 2028")).toBe("2028-06-30");
  });
  it("does not confuse an issue date with expiry", () => {
    expect(extractExpiryDate("Date of Issue: 01/01/2020")).toBeNull();
  });
  it("picks the expiry when both issue and expiry are present", () => {
    const text = "Date of Issue: 01/01/2020\nExpiry Date: 01/01/2030";
    expect(extractExpiryDate(text)).toBe("2030-01-01");
  });
  it("handles invalid dates safely", () => {
    expect(extractExpiryDate("Expiry Date: 31/02/2027")).toBeNull();
  });
  it("returns null when no label is present", () => {
    expect(extractExpiryDate("This certificate has no date")).toBeNull();
  });
});

describe("extractFields", () => {
  it("keeps issue and expiry distinct", () => {
    const fields = extractFields(
      "Passport\nDate of Issue: 02/03/2020\nDate of Expiry: 01/03/2030\nName: AISHA RAHMAN",
      "passport.txt",
    );
    expect(fields.issueDate).toBe("2020-03-02");
    expect(fields.expiryDate).toBe("2030-03-01");
    expect(fields.docType).toBe("ID Card");
  });
});

describe("expiry buckets", () => {
  function isoIn(days: number): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
  it("computes whole-day differences", () => {
    expect(daysUntil(isoIn(0))).toBe(0);
    expect(daysUntil(isoIn(10))).toBe(10);
    expect(daysUntil(isoIn(-3))).toBe(-3);
  });
  it("assigns buckets", () => {
    expect(expiryBucket(isoIn(-1))).toBe("expired");
    expect(expiryBucket(isoIn(5))).toBe("7");
    expect(expiryBucket(isoIn(20))).toBe("30");
    expect(expiryBucket(isoIn(80))).toBe("90");
    expect(expiryBucket(isoIn(200))).toBe("later");
  });
});

const baseDoc =
  "Certificate of Completion. This certifies that Aisha Rahman has successfully completed the Advanced Data Science programme with distinction. Registration number DS-2024-00981 issued by the National Institute of Technology.";

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: "doc_a",
    name: "certificate.pdf",
    sha256: "aaaa",
    phash: null,
    text: baseDoc,
    doc_type: "Certificate",
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("detectDuplicate", () => {
  it("returns No Match for an empty vault", () => {
    const result = detectDuplicate({ sha256: "x", phash: null, text: baseDoc }, []);
    expect(result.category).toBe("No Match Found");
    expect(result.matchId).toBeNull();
  });

  it("detects an exact duplicate by SHA-256", () => {
    const result = detectDuplicate({ sha256: "aaaa", phash: null, text: baseDoc }, [
      candidate(),
    ]);
    expect(result.category).toBe("Exact Duplicate");
    expect(result.similarity).toBe(1);
  });

  it("detects a renamed duplicate by SHA-256", () => {
    const result = detectDuplicate({ sha256: "aaaa", phash: null, text: baseDoc }, [
      candidate({ name: "renamed-copy-final-v2.pdf" }),
    ]);
    expect(result.category).toBe("Exact Duplicate");
    expect(result.matchName).toBe("renamed-copy-final-v2.pdf");
  });

  it("detects identical text saved as different bytes", () => {
    const result = detectDuplicate({ sha256: "bbbb", phash: null, text: baseDoc }, [
      candidate(),
    ]);
    expect(result.category).toBe("Likely Duplicate");
    expect(result.similarity).toBeGreaterThan(0.85);
  });

  it("detects slightly changed text as a likely version", () => {
    const changed = baseDoc.replace("with distinction", "with honours");
    const result = detectDuplicate({ sha256: "cccc", phash: null, text: changed }, [
      candidate(),
    ]);
    expect(["Likely Duplicate", "Similar Document"]).toContain(result.category);
    expect(result.isVersionCandidate).toBe(true);
  });

  it("does not match an unrelated document", () => {
    const other =
      "Electricity bill for the billing period January to March. Account number 99120. Amount payable is 1450 rupees. Due date is the fifteenth.";
    const result = detectDuplicate({ sha256: "dddd", phash: null, text: other }, [
      candidate(),
    ]);
    expect(result.category).toBe("No Match Found");
    expect(result.matchId).toBeNull();
  });

  it("does not over-match very short snippets", () => {
    const result = detectDuplicate({ sha256: "eeee", phash: null, text: "hello world" }, [
      candidate({ text: "hello world" }),
    ]);
    expect(result.category).not.toBe("Likely Duplicate");
  });
});
