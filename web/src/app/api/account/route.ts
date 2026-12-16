import { db } from "@/server/db";
import { log } from "@/server/log";
import { fail, ok, sameOrigin } from "@/server/request";
import { currentUser, endSession } from "@/server/session";

/** Full account deletion: the user row cascades to sessions and the wallet. Works while waiting for approval too. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const user = await currentUser();
  if (!user || user.status === "disabled") return fail(401, "signedOut");
  // Someone has to be able to approve new people.
  if (user.role === "admin" && (await db.user.count({ where: { role: "admin", status: "approved" } })) <= 1) {
    return fail(409, "lastAdmin");
  }
  await db.user.delete({ where: { id: user.id } });
  await endSession();
  log.info("account.deleted");
  return ok();
}
