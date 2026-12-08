import { NextResponse } from "next/server";
import { authenticate, createSession, setSessionCookie } from "@/lib/server/auth";
import { handleError } from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "").trim();
    const password = String(body.password || "");
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 },
      );
    }
    const user = authenticate(email, password);
    const { token, expires } = createSession(user.id);
    await setSessionCookie(token, expires);
    return NextResponse.json({ user, token });
  } catch (e) {
    return handleError(e);
  }
}
