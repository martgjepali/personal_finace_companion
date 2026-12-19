import { randomInt } from "node:crypto";
import { adminActionSchema, userIdSchema } from "@/lib/auth-schema";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { hashPassword } from "@/server/password";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { adminUser } from "@/server/session";

// No look-alike characters (0/o, 1/l/i), so it's easy to read out or type from a message.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/** A one-time password like "kx7p-m2qa-9tzr-h4wd" (about 98 bits). */
function temporaryPassword(): string {
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")).join("-");
}

/**
 * Approve, disable or re-enable someone, or reset their password. Disabling signs them out
 * everywhere at once. A reset also signs them out, and returns a one-time password (shown once to
 * the admin, never stored or logged) that they must replace after signing in.
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await adminUser();
  if (error) return error;
  const id = userIdSchema.safeParse((await ctx.params).id);
  const body = await readJson(req, adminActionSchema);
  if (!id.success || !body) return fail(400, "invalid");
  if (id.data === user.id) return fail(409, "self");

  const target = await db.user.findUnique({ where: { id: id.data }, select: { status: true } });
  if (!target) return fail(404, "notFound");

  const { action } = body;
  if (action === "resetPassword") {
    const temporary = temporaryPassword();
    await db.$transaction([
      db.user.update({ where: { id: id.data }, data: { passwordHash: await hashPassword(temporary), mustChangePassword: true } }),
      db.session.deleteMany({ where: { userId: id.data } }),
    ]);
    log.info("admin.user.passwordReset");
    return ok({ temporary });
  }
  if (action === "disable") {
    await db.$transaction([
      db.user.update({ where: { id: id.data }, data: { status: "disabled" } }),
      db.session.deleteMany({ where: { userId: id.data } }),
    ]);
  } else {
    await db.user.update({
      where: { id: id.data },
      // Re-enabling someone who was never approved approves them now.
      data: { status: "approved", ...(target.status === "pending" || action === "approve" ? { approvedAt: new Date() } : {}) },
    });
  }
  log.info("admin.user.updated", { action });
  return ok();
}

/** Remove someone's account and everything in it (used to decline a sign-up, too). */
export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await adminUser();
  if (error) return error;
  const id = userIdSchema.safeParse((await ctx.params).id);
  if (!id.success) return fail(400, "invalid");
  if (id.data === user.id) return fail(409, "self");
  const { count } = await db.user.deleteMany({ where: { id: id.data } });
  if (!count) return fail(404, "notFound");
  log.info("admin.user.deleted");
  return ok();
}
