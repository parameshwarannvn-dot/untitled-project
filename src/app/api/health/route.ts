import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public liveness probe used by the mobile app's "Test connection" button. */
export async function GET() {
  let database = "ok";
  try {
    getDb().prepare("SELECT 1 AS ok").get();
  } catch {
    database = "unavailable";
  }
  return NextResponse.json({
    ok: true,
    service: "DocuCheck",
    version: "1.0.0",
    database,
    time: new Date().toISOString(),
  });
}
