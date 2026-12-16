import "server-only";
import { deserialize, serialize } from "@/lib/store";
import { toDay } from "@/lib/recurrence";

/**
 * Clean a wallet sent by the browser: parse it with the same strict loader the app uses
 * (malformed items are dropped) and write it back out. Returns null if nothing usable is left.
 */
export function sanitizeWallet(raw: string): string | null {
  const parsed = deserialize(raw, toDay(new Date()));
  return parsed ? serialize(parsed.ledger, parsed.source) : null;
}
