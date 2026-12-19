import { askSchema } from "@/lib/auth-schema";
import { answer, greet } from "@/lib/ai/rules";
import { loadConfig, loadLedger, plausibleToday } from "@/server/assistant";
import { db } from "@/server/db";
import { askModel, hasModelKey } from "@/server/haiku";
import { log } from "@/server/log";
import { allow } from "@/server/rate-limit";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { adminUser } from "@/server/session";

/** Model calls a day per person: a ceiling on cost if something loops. Past it, the built-in rules answer. */
const AI_PER_DAY = 300;

/**
 * The assistant preview (owner only). Reads the asker's own wallet and answers with the AI model
 * (if turned on in Rules, with an API key set) or with the built-in rules. "__hello" returns the
 * opening check. The question itself is never stored or logged.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await adminUser();
  if (error) return error;
  if (!(await allow(`ask:${user.id}`, 60, 60_000))) return fail(429, "rateLimited");
  const body = await readJson(req, askSchema, 16_000);
  if (!body || !plausibleToday(body.today)) return fail(400, "invalid");
  try {
    const [config, { ledger, sample }, me] = await Promise.all([
      loadConfig(user.id),
      loadLedger(user.id, body.today),
      db.user.findUnique({ where: { id: user.id }, select: { aiConsentAt: true } }),
    ]);
    // aiReady: a key is set, so the chat can offer to switch to the AI in one tap.
    const base = { sample, name: config.name, aiReady: hasModelKey() };
    const wantsAi = config.engine === "ai" && !!me?.aiConsentAt;
    // The opening check is always the built-in rules (no model call), but says who will answer.
    if (body.question === "__hello") {
      const engine = wantsAi && hasModelKey() ? "ai" : "rules";
      return ok({ ...base, engine, notice: wantsAi && !hasModelKey() ? "noKey" : undefined, reply: greet(ledger, body.currency, config) });
    }

    // The AI only runs when the owner turned it on (that's their consent) and a key is set.
    let notice: "noKey" | "aiDown" | "dailyCap" | undefined;
    if (wantsAi) {
      if (!hasModelKey()) notice = "noKey";
      else if (!(await allow(`ai-day:${user.id}`, AI_PER_DAY, 86_400_000))) notice = "dailyCap";
      else {
        const ai = await askModel(body.question, body.history, ledger, body.currency, config, body.lang);
        if (ai) return ok({ ...base, engine: "ai", reply: ai.reply, memo: ai.memo });
        notice = "aiDown";
      }
    }
    return ok({ ...base, engine: "rules", notice, reply: answer(body.question, ledger, body.currency, config) });
  } catch (e) {
    log.error("assistant.ask.failed", { e });
    return fail(500, "server");
  }
}
