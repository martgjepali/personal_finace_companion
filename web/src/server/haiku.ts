import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { aiContext } from "@/lib/ai/context";
import { answerIntent, type BotConfig, type Intent, type Line, type Reply } from "@/lib/ai/rules";
import type { Ledger } from "@/lib/ledger";
import { money, MINOR_PER_MAJOR, type Currency } from "@/lib/money";
import { log } from "./log";

// The assistant with an AI model (Claude Haiku 5.5), owner preview.
//
// How it stays exact and private:
// - Claude only ever sees aiContext(): rounded totals by category, never names, labels, notes or ids.
// - It doesn't do the sums. It picks one of the app's own calculators (tools below) and the app
//   computes the exact answer and shows it. Those results are never sent back to the model.
// - For advice no calculator covers, it answers in a few sentences from the rounded summary.

export const MODEL = "claude-haiku-5-5";

/** An API key is set on the server (never sent to the browser). */
export const hasModelKey = () => !!process.env.ANTHROPIC_API_KEY;

const none = { type: "object" as const, properties: {}, required: [] as string[], additionalProperties: false };

const TOOLS: { tool: Anthropic.Tool; intent: Intent }[] = [
  {
    intent: "status",
    tool: {
      name: "money_check",
      description: "Overall check: cash now, anything overdue, payments due soon, low points ahead.",
      input_schema: none,
    },
  },
  { intent: "balance", tool: { name: "balance", description: "How much money the person has now, per account.", input_schema: none } },
  {
    intent: "afford",
    tool: {
      name: "can_afford",
      description:
        "Whether a purchase or payment of a given price fits, considering upcoming bills, income and the person's money cushion, and when it would fit.",
      input_schema: {
        type: "object",
        properties: {
          amount: { type: "number", description: "The price in whole units of the currency, e.g. 30000 for 30,000 lek." },
          currency: { type: "string", enum: ["ALL", "EUR"], description: "ALL for lek (L), EUR for euro (€)." },
        },
        required: ["amount", "currency"],
        additionalProperties: false,
      },
    },
  },
  {
    intent: "month",
    tool: { name: "this_month", description: "Money in and out so far this month, and what is still to come.", input_schema: none },
  },
  { intent: "upcoming", tool: { name: "bills_due", description: "Bills and payments due in the coming days.", input_schema: none } },
  {
    intent: "overdue",
    tool: { name: "overdue", description: "Payments that are late (past due and not marked paid).", input_schema: none },
  },
  {
    intent: "income",
    tool: { name: "income", description: "Income received this month and the next expected payments (salary etc.).", input_schema: none },
  },
  {
    intent: "subscriptions",
    tool: { name: "subscriptions", description: "Active subscriptions and what they cost per month and year.", input_schema: none },
  },
  { intent: "debts", tool: { name: "debts", description: "Debts left, interest rates and how much is paid off.", input_schema: none } },
  { intent: "payoff", tool: { name: "debt_plan", description: "Which debt to pay off first and how long it takes.", input_schema: none } },
  { intent: "monthEnd", tool: { name: "month_end", description: "The balance expected at the end of this month.", input_schema: none } },
  {
    intent: "lowest",
    tool: {
      name: "lowest_point",
      description: "The lowest the balance will get in the next 30 days, and whether it goes below zero or the cushion.",
      input_schema: none,
    },
  },
  {
    intent: "categories",
    tool: { name: "spending_by_category", description: "Where this month's planned spending goes, by category.", input_schema: none },
  },
];
const byName = new Map(TOOLS.map((t) => [t.tool.name, t.intent]));
const affordInput = z.object({ amount: z.number().positive().max(1e10), currency: z.enum(["ALL", "EUR"]) });

function systemPrompt(config: BotConfig, lang: "en" | "sq"): string {
  const own = config.rules.length
    ? `\n\nThe owner's own instructions. Follow them when a question is about these topics:\n${config.rules
        .map((r) => `- About ${r.keywords.map((k) => `"${k}"`).join(", ")}: ${r.reply}`)
        .join("\n")}`
    : "";
  return `You are ${config.name}, the money assistant in a personal finance app: a digital wallet that tracks income, expenses, subscriptions, debts and account balances, in Albanian lek (L) or euro.

How to answer:
- The app has exact calculators, offered as tools. When a question matches one, call it. The app then shows the person the exact result itself, so don't state or guess those numbers. Write nothing else, or at most one short sentence of context.
- Call more than one tool when the question needs it.
- For questions no tool covers (advice, explanations, planning), answer in at most four short sentences using the wallet summary in the message. Its amounts are rounded to the nearest 1,000, so say "about". Never invent figures that aren't in it.
- Reply in ${lang === "sq" ? "Albanian" : "English"}, or in the language the question is written in.
- Plain friendly words. No markdown, headings or tables.
- Don't recommend specific investments, stocks or crypto; say that's outside what you can help with.${own}`;
}

export interface AiResult {
  reply: Reply;
  /** What the model said, for the chat history it sees next time (never the app's exact figures). */
  memo: string;
}

/** Ask Claude. Returns null when it can't help (no key, error, refusal), so the caller falls back to the built-in rules. */
export async function askModel(
  question: string,
  history: { role: "user" | "assistant"; text: string }[],
  ledger: Ledger,
  cur: Currency,
  config: BotConfig,
  lang: "en" | "sq",
): Promise<AiResult | null> {
  if (!hasModelKey()) return null;
  const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });

  const past: Anthropic.MessageParam[] = [];
  for (const h of history) {
    if (past.length === 0 && h.role !== "user") continue; // the conversation must start with the person
    past.push({ role: h.role, content: h.text });
  }
  const summary = JSON.stringify(aiContext(ledger, cur));

  let response: Anthropic.Message;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 2048, // short chat replies; room for thinking
      output_config: { effort: "low" }, // chat: quick and cheap
      system: systemPrompt(config, lang),
      tools: TOOLS.map((t) => ({ ...t.tool, strict: true })),
      messages: [...past, { role: "user", content: `Wallet summary (rounded): ${summary}\n\nQuestion: ${question}` }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) log.error("assistant.model.auth", { status: e.status });
    else if (e instanceof Anthropic.RateLimitError) log.error("assistant.model.rateLimited", { status: e.status });
    else if (e instanceof Anthropic.APIError) log.error("assistant.model.failed", { status: e.status });
    else log.error("assistant.model.unreachable", { e });
    return null;
  }
  if (response.stop_reason === "refusal") return null;

  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 1_500);
  const lines: Line[] = text ? [{ key: "custom", values: { text } }] : [];
  let intent: Intent = "ai";
  let next = ["status", "balance", "afford"];
  const shown: string[] = [];

  for (const block of response.content) {
    if (block.type !== "tool_use") continue;
    const found = byName.get(block.name);
    if (!found) continue;
    let price = null;
    if (found === "afford") {
      const input = affordInput.safeParse(block.input);
      if (!input.success) continue;
      price = money(Math.round(input.data.amount * MINOR_PER_MAJOR[input.data.currency]), input.data.currency);
    }
    const r = answerIntent(found, ledger, cur, config, price);
    lines.push(...r.lines);
    intent = found;
    next = r.next;
    shown.push(block.name);
  }
  if (!lines.length) return null;
  const memo = [text, shown.length ? `(The app showed: ${shown.join(", ")}.)` : ""].filter(Boolean).join(" ").slice(0, 600);
  return { reply: { intent, lines, next }, memo };
}
