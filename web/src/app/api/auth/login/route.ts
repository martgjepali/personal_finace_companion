import { credentialsSchema } from "@/lib/auth-schema";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { burnTime, verifyPassword } from "@/server/password";
import { allow } from "@/server/rate-limit";
import { clientIp, fail, ok, readJson, sameOrigin } from "@/server/request";
import { startSession, sweepSessions } from "@/server/session";

const WINDOW = 15 * 60 * 1000;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  if (!(await allow(`login:ip:${clientIp(req)}`, 20, WINDOW))) return fail(429, "tooMany");
  const body = await readJson(req, credentialsSchema);
  if (!body) return fail(400, "invalid");
  // Per-account limit too, so one address can't be guessed at from many IPs.
  if (!(await allow(`login:email:${body.email}`, 8, WINDOW))) return fail(429, "tooMany");

  const user = await db.user.findUnique({ where: { email: body.email }, select: { id: true, passwordHash: true, status: true } });
  // Same answer (and about the same time) whether the email or the password is wrong.
  if (!user) {
    await burnTime(body.password);
    return fail(401, "wrong");
  }
  if (!(await verifyPassword(user.passwordHash, body.password))) return fail(401, "wrong");
  // Only said after the right password, so it doesn't reveal anything to a guesser.
  if (user.status === "disabled") return fail(403, "disabled");

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await startSession(user.id);
  void sweepSessions().catch(() => {});
  log.info("auth.login");
  return ok({ status: user.status });
}
