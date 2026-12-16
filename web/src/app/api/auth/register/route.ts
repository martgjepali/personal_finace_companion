import { registerSchema } from "@/lib/auth-schema";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { hashPassword } from "@/server/password";
import { allow } from "@/server/rate-limit";
import { clientIp, fail, ok, readJson, sameOrigin } from "@/server/request";
import { startSession } from "@/server/session";

const HOUR = 60 * 60 * 1000;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  if (!(await allow(`register:ip:${clientIp(req)}`, 5, HOUR))) return fail(429, "tooMany");
  const body = await readJson(req, registerSchema);
  if (!body) return fail(400, "invalid");

  const exists = await db.user.findUnique({ where: { email: body.email }, select: { id: true } });
  if (exists) return fail(409, "taken");
  try {
    const user = await db.user.create({
      data: { email: body.email, passwordHash: await hashPassword(body.password), lastLoginAt: new Date() },
      select: { id: true },
    });
    await startSession(user.id);
    log.info("auth.register");
    // New accounts wait for an admin to let them in.
    return ok({ status: "pending" });
  } catch (e) {
    // Two sign-ups for the same email at once: the unique index wins.
    if ((e as { code?: string }).code === "P2002") return fail(409, "taken");
    log.error("auth.register.failed", { e });
    return fail(500, "server");
  }
}
