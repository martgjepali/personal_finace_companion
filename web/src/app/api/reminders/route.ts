import { readReminderPrefs, reminderPrefsSchema, validZone } from "@/lib/reminders";
import { db } from "@/server/db";
import { countPush, emailReady, pushReady } from "@/server/notify";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { approvedUser } from "@/server/session";

/** Email reminders reach everyone only once a sending domain is set up; until then, the owner only. */
const emailFor = (role: string) => emailReady() && (role === "admin" || process.env.REMINDER_EMAIL_ALL === "true");

/** Your reminder settings, and what this server can send. */
export async function GET() {
  const { user, error } = await approvedUser();
  if (error) return error;
  const row = await db.user.findUnique({ where: { id: user.id }, select: { reminderPrefs: true } });
  return ok({
    prefs: readReminderPrefs(row?.reminderPrefs),
    devices: await countPush(user.id),
    push: pushReady() ? { publicKey: process.env.VAPID_PUBLIC_KEY } : null,
    email: emailFor(user.role),
  });
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await approvedUser();
  if (error) return error;
  const body = await readJson(req, reminderPrefsSchema);
  if (!body || !validZone(body.tz)) return fail(400, "invalid");
  await db.user.update({ where: { id: user.id }, data: { reminderPrefs: body } });
  return ok({ prefs: body });
}
