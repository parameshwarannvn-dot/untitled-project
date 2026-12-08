import { NextResponse } from "next/server";
import { createUser, createSession, setSessionCookie } from "@/lib/server/auth";
import { handleError } from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "").trim();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }
    const user = createUser(email, name, password);
    const { token, expires } = createSession(user.id);
    await setSessionCookie(token, expires);
    return NextResponse.json({ user, token });
  } catch (e) {
    return handleError(e);
  }
}
