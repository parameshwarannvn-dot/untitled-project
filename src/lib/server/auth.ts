import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb, nowIso, uid } from "./db";

export type Role = "admin" | "staff" | "student";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  created_at: string;
}

const COOKIE = "dc_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string, salt?: string) {
  const s = salt ?? crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .scryptSync(password, s, 64, { N: 16384, r: 8, p: 1 })
    .toString("hex");
  return { hash, salt: s };
}

export function verifyPassword(password: string, salt: string, expected: string) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createSession(userId: string): { token: string; expires: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(
    Date.now() + SESSION_DAYS * 864e5,
  ).toISOString();
  db.prepare(
    "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
  ).run(token, userId, nowIso(), expires);
  return { token, expires };
}

export function destroySession(token: string) {
  getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export function userFromToken(token: string | undefined): User | null {
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    )
    .get(token) as
    | (User & { expires_at: string })
    | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    destroySession(token);
    return null;
  }
  const { expires_at: _e, ...user } = row;
  return user as User;
}

/** Reads a bearer token from the Authorization header (used by the mobile app). */
export function bearerToken(request?: Request | null): string | undefined {
  if (!request) return undefined;
  const header = request.headers.get("authorization");
  if (!header) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : undefined;
}

/**
 * Current user. Prefers a bearer token (native mobile clients) and falls back
 * to the session cookie used by the browser application.
 */
export async function currentUser(request?: Request | null): Promise<User | null> {
  const token = bearerToken(request);
  if (token) return userFromToken(token);
  const store = await cookies();
  return userFromToken(store.get(COOKIE)?.value);
}

export async function requireUser(request?: Request | null): Promise<User> {
  const user = await currentUser(request);
  if (!user) throw new AuthError("Sign in to continue", 401);
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export const SESSION_COOKIE = COOKIE;

export async function setSessionCookie(token: string, expires: string) {
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expires),
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export function createUser(
  email: string,
  name: string,
  password: string,
  role: Role = "student",
): User {
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(normalized);
  if (existing) throw new AuthError("That email is already registered", 409);
  const { hash, salt } = hashPassword(password);
  const user: User = {
    id: uid("usr_"),
    email: normalized,
    name: name.trim() || normalized.split("@")[0],
    role,
    created_at: nowIso(),
  };
  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, salt, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(user.id, user.email, user.name, hash, salt, user.role, user.created_at);
  return user;
}

export function authenticate(email: string, password: string): User {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as
    | {
        id: string;
        email: string;
        name: string;
        password_hash: string;
        salt: string;
        role: Role;
        created_at: string;
      }
    | undefined;
  if (!row || !verifyPassword(password, row.salt, row.password_hash)) {
    throw new AuthError("Incorrect email or password", 401);
  }
  const { password_hash: _p, salt: _s, ...user } = row;
  return user as User;
}

export function listUsers(): User[] {
  return getDb()
    .prepare(
      "SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC",
    )
    .all() as unknown as User[];
}

export function logActivity(
  userId: string,
  action: string,
  docId: string | null,
  docName: string | null,
  detail: string,
) {
  getDb()
    .prepare(
      `INSERT INTO activity (id, user_id, action, doc_id, doc_name, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(uid("act_"), userId, action, docId, docName, detail, nowIso());
}

/**
 * Updates the signed-in user's display name and/or password. Changing the
 * password requires the current one, so a stolen session token cannot silently
 * lock the real owner out.
 */
export function updateProfile(
  userId: string,
  input: { name?: string; currentPassword?: string; newPassword?: string },
): User {
  const db = getDb();
  const row = db
    .prepare("SELECT id, email, name, password_hash, salt, role, created_at FROM users WHERE id = ?")
    .get(userId) as
    | {
        id: string;
        email: string;
        name: string;
        password_hash: string;
        salt: string;
        role: Role;
        created_at: string;
      }
    | undefined;
  if (!row) throw new AuthError("Account not found", 404);

  const name =
    typeof input.name === "string" && input.name.trim()
      ? input.name.trim().slice(0, 80)
      : row.name;

  if (input.newPassword) {
    if (input.newPassword.length < 8) {
      throw new AuthError("New password must be at least 8 characters", 400);
    }
    if (!input.currentPassword || !verifyPassword(input.currentPassword, row.salt, row.password_hash)) {
      throw new AuthError("Your current password is incorrect", 403);
    }
    const { hash, salt } = hashPassword(input.newPassword);
    db.prepare("UPDATE users SET name = ?, password_hash = ?, salt = ? WHERE id = ?").run(
      name,
      hash,
      salt,
      userId,
    );
  } else {
    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, userId);
  }

  return {
    id: row.id,
    email: row.email,
    name,
    role: row.role,
    created_at: row.created_at,
  };
}

