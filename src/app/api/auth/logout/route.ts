import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  bearerToken,
  clearSessionCookie,
  destroySession,
  SESSION_COOKIE,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  const store = await cookies();
  const cookieToken = store.get(SESSION_COOKIE)?.value;
  const headerToken = bearerToken(request);
  const token = headerToken || cookieToken;
  if (token) destroySession(token);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
