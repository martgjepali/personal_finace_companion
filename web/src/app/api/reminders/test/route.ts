import { readReminderPrefs } from "@/lib/reminders";
import { db } from "@/server/db";
import { sendPush } from "@/server/notify";
import { allow } from "@/server/rate-limit";
import { fail, ok, sameOrigin } from "@/server/request";
import { approvedUser } from "@/server/session";

/** "Send a test": proves notifications reach your devices, without waiting for a renewal. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const { user, error } = await approvedUser();
  if (error) return error;
  if (!(await allow(`push-test:${user.id}`, 5, 3_600_000))) return fail(429, "tooMany");
  const row = await db.user.findUnique({ where: { id: user.id }, select: { reminderPrefs: true } });
  const { lang } = readReminderPrefs(row?.reminderPrefs);
  const sent = await sendPush(user.id, {
    title: lang === "sq" ? "Njoftimet funksionojnë" : "Notifications work",
    body: lang === "sq" ? "Do të të kujtojmë para se të rinovohet një abonim." : "We'll remind you before a subscription renews.",
    url: "/settings#notify",
  });
  return ok({ sent });
}
