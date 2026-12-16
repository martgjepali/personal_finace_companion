import { botConfigSchema } from "@/lib/auth-schema";
import { loadConfig, saveConfig } from "@/server/assistant";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { adminUser } from "@/server/session";

/** The owner's assistant settings: name, money cushion and custom rules. */
export async function GET() {
  const { user, error } = await adminUser();
  if (error) return error;
  return ok({ config: await loadConfig(user.id) });
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await adminUser();
  if (error) return error;
  const body = await readJson(req, botConfigSchema, 32_000);
  if (!body) return fail(400, "invalid");
  await saveConfig(user.id, body);
  return ok({ config: body });
}
