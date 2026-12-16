import "server-only";
import { botConfigSchema } from "@/lib/auth-schema";
import { DEFAULT_CONFIG, type BotConfig } from "@/lib/ai/rules";
import { demoLedger } from "@/lib/demo-ledger";
import type { Ledger } from "@/lib/ledger";
import { parseDay } from "@/lib/recurrence";
import { deserialize } from "@/lib/store";
import { decrypt, encrypt } from "./crypto";
import { db } from "./db";

// The assistant preview reads straight from the database, always scoped to the asker's own id.
// Its settings hold free text, so they are encrypted, bound to the user and to their purpose.

const configContext = (userId: string) => `assistant:${userId}`;

export async function loadConfig(userId: string): Promise<BotConfig> {
  const row = await db.assistantConfig.findUnique({ where: { userId } });
  if (!row) return DEFAULT_CONFIG;
  const parsed = botConfigSchema.safeParse(JSON.parse(decrypt(row.data, configContext(userId))));
  return parsed.success ? parsed.data : DEFAULT_CONFIG;
}

export async function saveConfig(userId: string, config: BotConfig) {
  const data = encrypt(JSON.stringify(config), configContext(userId));
  await db.assistantConfig.upsert({ where: { userId }, create: { userId, data }, update: { data } });
}

/** The saved wallet as of `today`; the sample wallet when nothing is saved yet (same as the app shows). */
export async function loadLedger(userId: string, today: string): Promise<{ ledger: Ledger; sample: boolean }> {
  const row = await db.wallet.findUnique({ where: { userId } });
  const saved = row ? deserialize(decrypt(row.data, userId), today) : null;
  if (saved) return { ledger: saved.ledger, sample: saved.source === "sample" };
  return { ledger: { ...demoLedger(parseDay(today)), today }, sample: true };
}

/** The asker's own date may differ from the server's by a time zone, never by more than a day. */
export function plausibleToday(day: string, now = new Date()): boolean {
  const t = Date.parse(`${day}T12:00:00Z`);
  return Number.isFinite(t) && Math.abs(t - now.getTime()) <= 40 * 3_600_000;
}
