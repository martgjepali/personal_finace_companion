// The AI assistant (a future paid feature). Every capability goes through this interface,
// and only ever receives an AiContext (see context.ts), never the wallet itself.
import type { AiContext } from "./context";

export type AssistantResult = { ok: true; text: string } | { ok: false; reason: "notEnabled" };

export interface AssistantProvider {
  summarizeMonth(input: AiContext): Promise<AssistantResult>;
  suggestBudget(input: AiContext): Promise<AssistantResult>;
  explainDebtStrategy(input: AiContext): Promise<AssistantResult>;
}

/** What ships today: the assistant is switched off, and nothing leaves the app. */
export class NullProvider implements AssistantProvider {
  private readonly off: AssistantResult = { ok: false, reason: "notEnabled" };
  summarizeMonth = async () => this.off;
  suggestBudget = async () => this.off;
  explainDebtStrategy = async () => this.off;
}
