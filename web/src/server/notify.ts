import "server-only";
import { createHash } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import { Resend } from "resend";
import { z } from "zod";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import { log } from "./log";

// Sending reminders: device notifications (Web Push) and email (Resend).
// Push addresses are stored encrypted; message contents are never logged.

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(1_000).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushTarget = z.infer<typeof pushSubscriptionSchema>;

const hashEndpoint = (endpoint: string) => createHash("sha256").update(endpoint).digest("base64url");
const context = (userId: string) => `push:${userId}`;

export const pushReady = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const emailReady = () => !!process.env.RESEND_API_KEY;

/** Remember a device. The same device signing up again replaces its old entry. */
export async function savePush(userId: string, sub: PushTarget) {
  const endpointHash = hashEndpoint(sub.endpoint);
  const data = encrypt(JSON.stringify(sub), context(userId));
  await db.pushSubscription.upsert({ where: { endpointHash }, create: { userId, endpointHash, data }, update: { userId, data } });
}

export async function removePush(userId: string, endpoint: string) {
  await db.pushSubscription.deleteMany({ where: { userId, endpointHash: hashEndpoint(endpoint) } });
}

export const countPush = (userId: string) => db.pushSubscription.count({ where: { userId } });

/** Send to every device of one person. Returns how many got it; devices that unsubscribed are forgotten. */
export async function sendPush(userId: string, message: { title: string; body: string; url: string }): Promise<number> {
  if (!pushReady()) return 0;
  setVapidDetails(
    process.env.VAPID_SUBJECT ?? "https://personal-finance-companion.vercel.app",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const rows = await db.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  for (const row of rows) {
    let sub: PushTarget;
    try {
      sub = pushSubscriptionSchema.parse(JSON.parse(decrypt(row.data, context(userId))));
    } catch {
      await db.pushSubscription.delete({ where: { id: row.id } }).catch(() => {});
      continue;
    }
    try {
      await sendNotification(sub, JSON.stringify(message), { TTL: 12 * 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // 404/410: the browser dropped this subscription (app removed, permission revoked).
      if (status === 404 || status === 410) await db.pushSubscription.delete({ where: { id: row.id } }).catch(() => {});
      else log.error("reminders.push.failed", { status });
    }
  }
  return sent;
}

/** Send one plain-text email. Without a verified domain, Resend only delivers to its own account's address. */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!emailReady()) return false;
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.REMINDER_EMAIL_FROM ?? "Finance Companion <onboarding@resend.dev>",
    to,
    subject,
    text,
  });
  if (error) {
    log.error("reminders.email.failed", { name: error.name });
    return false;
  }
  return true;
}
