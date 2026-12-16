import { askSchema } from "@/lib/auth-schema";
import { answer, greet } from "@/lib/ai/rules";
import { loadConfig, loadLedger, plausibleToday } from "@/server/assistant";
import { log } from "@/server/log";
import { allow } from "@/server/rate-limit";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { adminUser } from "@/server/session";

/**
 * The free assistant preview (owner only): answers a question about the asker's own wallet
 * with built-in rules, no AI model. The question itself is never stored or logged.
 * An empty question ("__hello") returns the opening check instead.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await adminUser();
  if (error) return error;
  if (!(await allow(`ask:${user.id}`, 60, 60_000))) return fail(429, "rateLimited");
  const body = await readJson(req, askSchema);
  if (!body || !plausibleToday(body.today)) return fail(400, "invalid");
  try {
    const [config, { ledger, sample }] = await Promise.all([loadConfig(user.id), loadLedger(user.id, body.today)]);
    const reply = body.question === "__hello" ? greet(ledger, body.currency, config) : answer(body.question, ledger, body.currency, config);
    return ok({ reply, sample, name: config.name });
  } catch (e) {
    log.error("assistant.ask.failed", { e });
    return fail(500, "server");
  }
}
