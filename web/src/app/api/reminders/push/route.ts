import { z } from "zod";
import { countPush, pushSubscriptionSchema, removePush, savePush } from "@/server/notify";
import { allow } from "@/server/rate-limit";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { approvedUser } from "@/server/session";

/** This device agreed to notifications: remember where to send them (stored encrypted). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await approvedUser();
  if (error) return error;
  if (!(await allow(`push:${user.id}`, 20, 3_600_000))) return fail(429, "tooMany");
  const body = await readJson(req, pushSubscriptionSchema);
  if (!body) return fail(400, "invalid");
  if ((await countPush(user.id)) >= 10) return fail(409, "tooManyDevices");
  await savePush(user.id, body);
  return ok({ devices: await countPush(user.id) });
}

/** This device turned notifications off. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await approvedUser();
  if (error) return error;
  const body = await readJson(req, z.object({ endpoint: z.string().max(1_000) }));
  if (!body) return fail(400, "invalid");
  await removePush(user.id, body.endpoint);
  return ok({ devices: await countPush(user.id) });
}
