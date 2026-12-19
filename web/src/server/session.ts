import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { fail } from "./request";

// The cookie holds a random token; the database keeps only its SHA-256, so a leaked
// database can't be turned into working sessions.
export const SESSION_COOKIE = "pfc_session";
const DAY = 24 * 60 * 60 * 1000;
const LIFETIME = 30 * DAY;
const RENEW_WHEN_LEFT = 15 * DAY;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

async function setCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LIFETIME);
  await db.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  await setCookie(token, expiresAt);
}

/** Signs someone out on every device except this one (after a password change). */
export async function endOtherSessions(userId: string) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await db.session.deleteMany({ where: { userId, ...(token ? { id: { not: hashToken(token) } } : {}) } });
}

export type Viewer = {
  id: string;
  email: string;
  role: "user" | "admin";
  status: "pending" | "approved" | "disabled";
  mustChangePassword: boolean;
};

/** The signed-in person (any status), or null. Extends a session that is past half its life. */
export async function currentUser(): Promise<Viewer | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const session = await db.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { select: { id: true, email: true, role: true, status: true, mustChangePassword: true } } },
  });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (session.expiresAt.getTime() - now < RENEW_WHEN_LEFT) {
    const expiresAt = new Date(now + LIFETIME);
    await db.session.update({ where: { id: session.id }, data: { expiresAt } });
    await setCookie(token, expiresAt);
  }
  return session.user;
}

/**
 * The signed-in, approved person's id: what every wallet query is scoped by.
 * Returns a ready error response for anyone else (signed out, waiting for approval).
 */
export async function approvedUser(): Promise<{ user: Viewer; error?: never } | { user?: never; error: Response }> {
  const user = await currentUser();
  if (!user || user.status === "disabled") return { error: fail(401, "signedOut") };
  if (user.status !== "approved") return { error: fail(403, "pending") };
  return { user };
}

/** Same as approvedUser, but only for admins. Anyone else gets a plain 404. */
export async function adminUser(): Promise<{ user: Viewer; error?: never } | { user?: never; error: Response }> {
  const res = await approvedUser();
  if (res.error) return res;
  if (res.user.role !== "admin") return { error: fail(404, "notFound") };
  return res;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Housekeeping: drop expired sessions (run opportunistically on sign-in). */
export const sweepSessions = () => db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
