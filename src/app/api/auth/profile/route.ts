import { NextResponse } from "next/server";
import { requireUserOr401, handleError } from "@/lib/server/http";
import { updateProfile } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const auth = await requireUserOr401(request);
    if ("response" in auth) return auth.response;
    const { user } = auth;
    const body = await request.json().catch(() => ({}));
    const updated = updateProfile(user.id, {
      name: typeof body.name === "string" ? body.name : undefined,
      currentPassword:
        typeof body.currentPassword === "string" ? body.currentPassword : undefined,
      newPassword: typeof body.newPassword === "string" ? body.newPassword : undefined,
    });
    return NextResponse.json({ user: updated });
  } catch (e) {
    return handleError(e);
  }
}
