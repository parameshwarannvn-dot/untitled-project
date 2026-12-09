/**
 * End-to-end integration test against a running DocuCheck server.
 * Run with: bun run scripts/tests/integration.ts
 * Requires the Next.js dev/prod server on http://localhost:4000.
 */

const BASE = process.env.DOCUCHECK_BASE_URL || "http://localhost:4000";

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(condition: unknown, label: string, detail?: unknown) {
  if (condition) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failed++;
    failures.push(label);
    console.error(`  FAIL ${label}`, detail ?? "");
  }
}

async function json(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && typeof init.body === "string") headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers };
}

async function upload(token: string, name: string, content: string, type = "text/plain") {
  const form = new FormData();
  form.append("file", new File([content], name, { type }));
  const res = await fetch(`${BASE}/api/documents/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const stamp = Date.now();
const A_EMAIL = `alice.${stamp}@example.com`;
const B_EMAIL = `bob.${stamp}@example.com`;
const PASSWORD = "supersecret123";
const UNIQUE = `ZEBRA${stamp}`;

const CERT_TEXT = `Certificate of Completion
This certifies that Alice Example has completed the Advanced Data Science programme.
Registration number ${UNIQUE}-001 issued by the National Institute of Technology.
Date of Issue: 02/03/2020
Expiry Date: 12/31/2027
`;

const UNRELATED_TEXT = `Electricity Bill
Account number 99881. Billing period January to March 2024.
Amount payable 1450 rupees. Due date 15/04/2024. Payment receipt enclosed.
Customer address: 42 Long Street, Springfield.
`;

async function main() {
  console.log(`\nDocuCheck integration tests → ${BASE}\n`);

  // Health
  const health = await json("/api/health");
  check(health.status === 200 && health.body?.ok === true, "health endpoint responds", health);

  // Register two users
  const regA = await json("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "Alice Example", email: A_EMAIL, password: PASSWORD }),
  });
  check(regA.status === 200 && !!regA.body?.token, "register user A", regA.body);
  const tokenA = regA.body?.token as string;

  const regB = await json("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "Bob Example", email: B_EMAIL, password: PASSWORD }),
  });
  check(regB.status === 200 && !!regB.body?.token, "register user B", regB.body);
  const tokenB = regB.body?.token as string;

  // Session validation
  const sessionA = await json("/api/auth/session", {}, tokenA);
  check(sessionA.body?.user?.email === A_EMAIL, "bearer token resolves the session", sessionA.body);
  const noAuth = await json("/api/documents");
  check(noAuth.status === 401, "unauthenticated document list is rejected", noAuth.status);
  const badAuth = await json("/api/documents", {}, "not-a-real-token");
  check(badAuth.status === 401, "invalid bearer token is rejected", badAuth.status);

  // Upload original
  const up1 = await upload(tokenA, "certificate.txt", CERT_TEXT);
  const doc1 = up1.body?.results?.[0]?.document;
  check(up1.status === 200 && !!doc1?.id, "A uploads a document", up1.body);
  check(doc1?.category === "original", "first document is classified original", doc1?.category);
  check(doc1?.expiry_date === "2027-12-31", "expiry date extracted correctly", doc1?.expiry_date);

  // Exact duplicate under a new filename
  const up2 = await upload(tokenA, "certificate-renamed-copy.txt", CERT_TEXT);
  const doc2 = up2.body?.results?.[0]?.document;
  check(doc2?.category === "Exact Duplicate", "renamed identical file is an exact duplicate", doc2?.category);
  check(doc2?.match_id === doc1?.id, "duplicate points at the original", { match: doc2?.match_id, original: doc1?.id });

  // Slightly changed text
  const changed = CERT_TEXT.replace("Advanced Data Science", "Applied Data Science");
  const up3 = await upload(tokenA, "certificate-updated.txt", changed);
  const doc3 = up3.body?.results?.[0]?.document;
  check(
    doc3?.category === "Likely Duplicate" || doc3?.category === "Similar Document",
    "slightly changed text is detected as a duplicate/similar document",
    doc3?.category,
  );

  // Unrelated
  const up4 = await upload(tokenA, "bill.txt", UNRELATED_TEXT);
  const doc4 = up4.body?.results?.[0]?.document;
  check(doc4?.category === "original", "unrelated document is not a false positive", doc4?.category);
  check(doc4?.match_id === null, "unrelated document has no match link", doc4?.match_id);

  // B uploads the SAME bytes as A's original — must not match A's private doc
  const upB = await upload(tokenB, "bob-certificate.txt", CERT_TEXT);
  const docB = upB.body?.results?.[0]?.document;
  check(upB.status === 200 && !!docB?.id, "B uploads a document", upB.body);
  check(docB?.match_id === null, "B's identical file does not match A's private document", docB?.match_id);
  check(docB?.category === "original", "B's file is treated as a new original", docB?.category);

  // Ownership isolation
  const crossGet = await json(`/api/documents/${doc1.id}`, {}, tokenB);
  check(crossGet.status === 404, "B cannot read A's document metadata", crossGet.status);
  const crossFile = await json(`/api/documents/${doc1.id}/file`, {}, tokenB);
  check(crossFile.status === 404, "B cannot download A's file", crossFile.status);
  const crossAnalysis = await json(`/api/documents/${doc1.id}/analysis`, {}, tokenB);
  check(crossAnalysis.status === 404, "B cannot read A's extracted text", crossAnalysis.status);
  const crossVersions = await json(`/api/documents/${doc1.id}/versions`, {}, tokenB);
  check(crossVersions.status === 404, "B cannot read A's versions", crossVersions.status);
  const crossPromote = await json(
    `/api/documents/${doc1.id}`,
    { method: "PATCH", body: JSON.stringify({ action: "promote" }) },
    tokenB,
  );
  check(crossPromote.status === 404, "B cannot promote A's document", crossPromote.status);
  const crossDelete = await json(`/api/documents/${doc1.id}`, { method: "DELETE" }, tokenB);
  check(crossDelete.status === 404, "B cannot delete A's document", crossDelete.status);

  // A can read/download own file
  const ownGet = await json(`/api/documents/${doc1.id}`, {}, tokenA);
  check(ownGet.status === 200 && ownGet.body?.document?.id === doc1.id, "A can read own document", ownGet.status);
  const ownFile = await fetch(`${BASE}/api/documents/${doc1.id}/file`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  check(ownFile.status === 200, "A can download own file", ownFile.status);
  check(
    (ownFile.headers.get("content-type") || "").startsWith("text/plain"),
    "downloaded file has a safe content type",
    ownFile.headers.get("content-type"),
  );
  const ownText = await ownFile.text();
  check(ownText.includes(UNIQUE), "downloaded file content matches", ownText.slice(0, 40));

  // Stats/search scoping
  const statsA = await json("/api/stats", {}, tokenA);
  const statsB = await json("/api/stats", {}, tokenB);
  check(statsA.body?.total >= 4, "A sees own documents in stats", statsA.body?.total);
  check(statsB.body?.total === 1, "B's stats exclude A's documents", statsB.body?.total);
  const searchB = await json(`/api/search?q=${encodeURIComponent(UNIQUE)}`, {}, tokenB);
  check(
    (searchB.body?.results?.length ?? 0) === 0,
    "B's search cannot see A's document text",
    searchB.body?.results?.length,
  );
  const searchA = await json(`/api/search?q=${encodeURIComponent(UNIQUE)}`, {}, tokenA);
  check((searchA.body?.results?.length ?? 0) >= 1, "A's search finds their document", searchA.body?.results?.length);

  // Expiry buckets
  const expiry = await json("/api/expiry", {}, tokenA);
  check(
    expiry.body?.upcoming?.some((d: any) => d.id === doc1.id && d.expiry_date === "2027-12-31"),
    "expiry endpoint lists the extracted expiry",
    expiry.body?.upcoming?.map((d: any) => d.expiry_date),
  );
  check(typeof expiry.body?.buckets?.d90 === "number", "expiry endpoint returns 7/30/90 buckets", expiry.body?.buckets);

  // Promote own duplicate
  const promote = await json(
    `/api/documents/${doc2.id}`,
    { method: "PATCH", body: JSON.stringify({ action: "promote" }) },
    tokenA,
  );
  check(promote.status === 200, "A can promote own duplicate", promote.status);
  const afterPromote = await json(`/api/documents/${doc2.id}`, {}, tokenA);
  check(afterPromote.body?.document?.category === "original", "promoted document becomes original", afterPromote.body?.document?.category);

  // Delete own document
  const del = await json(`/api/documents/${doc4.id}`, { method: "DELETE" }, tokenA);
  check(del.status === 200, "A can delete own document", del.status);
  const listAfter = await json("/api/documents?scope=all", {}, tokenA);
  check(
    !(listAfter.body?.documents || []).some((d: any) => d.id === doc4.id),
    "deleted document disappears from the list",
  );

  // Validation
  const badType = await upload(tokenA, "payload.html", "<script>alert(1)</script>", "text/html");
  check(badType.status === 400, "unsupported extension is rejected", badType.status);
  const spoofed = await upload(tokenA, "fake.png", "<html>not an image</html>", "image/png");
  check(spoofed.status === 400, "spoofed image bytes are rejected", spoofed.status);

  // Profile update
  const profile = await json(
    "/api/auth/profile",
    { method: "PATCH", body: JSON.stringify({ name: "Alice Updated" }) },
    tokenA,
  );
  check(profile.status === 200 && profile.body?.user?.name === "Alice Updated", "profile name can be updated", profile.body);
  const wrongPass = await json(
    "/api/auth/profile",
    { method: "PATCH", body: JSON.stringify({ currentPassword: "wrong", newPassword: "anothersecret1" }) },
    tokenA,
  );
  check(wrongPass.status === 403, "password change requires the current password", wrongPass.status);

  // Logout invalidates the token
  await json("/api/auth/logout", { method: "POST" }, tokenB);
  const afterLogout = await json("/api/documents", {}, tokenB);
  check(afterLogout.status === 401, "logout invalidates the bearer token", afterLogout.status);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.error("Failed checks:", failures.join("; "));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("Integration test crashed:", e);
  process.exit(1);
});
