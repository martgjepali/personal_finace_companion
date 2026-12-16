import { fail, ok, sameOrigin } from "@/server/request";
import { endSession } from "@/server/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  await endSession();
  return ok();
}
