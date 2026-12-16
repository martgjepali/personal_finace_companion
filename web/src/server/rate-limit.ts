import "server-only";
import { createHash } from "node:crypto";
import { db } from "./db";

/**
 * Fixed-window limit kept in the database, so it holds across serverless instances.
 * Keys are hashed: no IP address or email is stored in plain text.
 * Returns true when the attempt is allowed.
 */
export async function allow(key: string, max: number, windowMs: number): Promise<boolean> {
  const id = createHash("sha256").update(key).digest("base64url");
  const now = new Date();
  const row = await db.rateLimit.findUnique({ where: { key: id } });
  if (!row || now.getTime() - row.windowStart.getTime() >= windowMs) {
    await db.rateLimit.upsert({
      where: { key: id },
      create: { key: id, count: 1, windowStart: now },
      update: { count: 1, windowStart: now },
    });
    return true;
  }
  if (row.count >= max) return false;
  await db.rateLimit.update({ where: { key: id }, data: { count: { increment: 1 } } });
  return true;
}
