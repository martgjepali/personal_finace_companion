import { changePasswordSchema } from "@/lib/auth-schema";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { hashPassword, verifyPassword } from "@/server/password";
import { allow } from "@/server/rate-limit";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { currentUser, endOtherSessions } from "@/server/session";

/** Change your own password. Your other devices are signed out; this one stays signed in. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const user = await currentUser();
  if (!user || user.status === "disabled") return fail(401, "signedOut");
  // Guessing the current password from a stolen session is slowed down like a login.
  if (!(await allow(`password:${user.id}`, 8, 15 * 60_000))) return fail(429, "tooMany");
  const body = await readJson(req, changePasswordSchema);
  if (!body) return fail(400, "invalid");

  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(row.passwordHash, body.current))) return fail(403, "wrongPassword");
  if (body.current === body.next) return fail(400, "samePassword");

  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(body.next), mustChangePassword: false } });
  await endOtherSessions(user.id);
  log.info("account.passwordChanged");
  return ok();
}
