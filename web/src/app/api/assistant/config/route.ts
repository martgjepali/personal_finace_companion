import { botConfigSchema } from "@/lib/auth-schema";
import { loadConfig, saveConfig } from "@/server/assistant";
import { db } from "@/server/db";
import { hasModelKey, MODEL } from "@/server/haiku";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { adminUser } from "@/server/session";

/** The owner's assistant settings: name, money cushion, custom answers, and whether the AI model answers. */
export async function GET() {
  const { user, error } = await adminUser();
  if (error) return error;
  return ok({ config: await loadConfig(user.id), hasKey: hasModelKey(), model: MODEL });
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await adminUser();
  if (error) return error;
  const body = await readJson(req, botConfigSchema, 32_000);
  if (!body) return fail(400, "invalid");
  await saveConfig(user.id, body);
  // Choosing the AI is the consent to send the rounded summary to the model; choosing rules withdraws it.
  const me = await db.user.findUnique({ where: { id: user.id }, select: { aiConsentAt: true } });
  if (body.engine === "ai" && !me?.aiConsentAt) await db.user.update({ where: { id: user.id }, data: { aiConsentAt: new Date() } });
  if (body.engine === "rules" && me?.aiConsentAt) await db.user.update({ where: { id: user.id }, data: { aiConsentAt: null } });
  return ok({ config: body, hasKey: hasModelKey(), model: MODEL });
}
