import "server-only";
import { NullProvider, type AssistantProvider } from "@/lib/ai/assistant";

/**
 * Feature flag. Off unless AI_ENABLED is exactly "true"; paid-plan gating will sit behind it too.
 * Even when on, a person's data is only used after they consent (User.aiConsentAt).
 */
export const aiEnabled = () => process.env.AI_ENABLED === "true";

/** The provider in use. Only the switched-off one exists so far. */
export function assistant(): AssistantProvider {
  return new NullProvider();
}
