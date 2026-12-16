import { db } from "@/server/db";
import { log } from "@/server/log";
import { fail, ok, sameOrigin } from "@/server/request";
import { currentUserId, endSession } from "@/server/session";

/** Full account deletion: the user row cascades to sessions and the wallet. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const userId = await currentUserId();
  if (!userId) return fail(401, "signedOut");
  await db.user.delete({ where: { id: userId } });
  await endSession();
  log.info("account.deleted");
  return ok();
}
