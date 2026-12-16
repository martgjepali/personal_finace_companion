import { aiInterestSchema } from "@/lib/auth-schema";
import { aiEnabled } from "@/server/ai";
import { db } from "@/server/db";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { approvedUser } from "@/server/session";

/** Whether the assistant is on (not yet: it's a future paid feature) and whether this person asked to hear about it. */
export async function GET() {
  const { user, error } = await approvedUser();
  if (error) return error;
  const row = await db.user.findUnique({ where: { id: user.id }, select: { aiInterestAt: true } });
  // The owner gets a free, rule-based preview while the paid AI version is being planned.
  return ok({ enabled: aiEnabled(), interested: !!row?.aiInterestAt, preview: user.role === "admin" });
}

/** Join or leave the list for the AI assistant launch. */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await approvedUser();
  if (error) return error;
  const body = await readJson(req, aiInterestSchema);
  if (!body) return fail(400, "invalid");
  await db.user.update({ where: { id: user.id }, data: { aiInterestAt: body.interested ? new Date() : null } });
  return ok({ interested: body.interested });
}
