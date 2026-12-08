import { NextResponse } from "next/server";
import { AuthError, currentUser, type User } from "./auth";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireUserOr401(request?: Request | null): Promise<
  { user: User } | { response: NextResponse }
> {
  try {
    const user = await currentUser(request);
    if (!user) return { response: jsonError("Sign in to continue", 401) };
    return { user };
  } catch (e) {
    if (e instanceof AuthError) return { response: jsonError(e.message, e.status) };
    throw e;
  }
}

export function handleError(e: unknown) {
  if (e instanceof AuthError) return jsonError(e.message, e.status);
  const message = e instanceof Error ? e.message : "Unexpected server error";
  console.error("[api]", e);
  return jsonError(message, 500);
}
