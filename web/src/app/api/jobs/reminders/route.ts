import { createHash } from "node:crypto";
import { handleSchedule } from "@vercel/schedules";
import { dayIn, dueRenewals, emailMessage, pushMessage, readReminderPrefs } from "@/lib/reminders";
import { loadLedger } from "@/server/assistant";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { emailReady, sendEmail, sendPush } from "@/server/notify";
import { log } from "@/server/log";

// Runs every morning (see vercel.json "schedules"). A private function: only Vercel's scheduler can
// call it. For each person with reminders on, it finds subscriptions renewing within their chosen
// number of days and tells them once per renewal (ReminderSent), by notification and/or email.

const sentKey = (key: string) => createHash("sha256").update(key).digest("base64url");
// Sample wallet labels are translation keys; a real wallet's labels are the person's own words.
const plainLabel = (label: string, lang: "en" | "sq") => (label.startsWith("demo.") ? (lang === "sq" ? "Abonim" : "Subscription") : label);

export const POST = handleSchedule(async () => {
  const people = await db.user.findMany({
    where: { status: "approved", OR: [{ pushSubscriptions: { some: {} } }, { reminderPrefs: { not: Prisma.DbNull } }] },
    select: { id: true, email: true, role: true, reminderPrefs: true, _count: { select: { pushSubscriptions: true } } },
  });
  const emailAll = process.env.REMINDER_EMAIL_ALL === "true";
  let told = 0;

  for (const person of people) {
    try {
      const prefs = readReminderPrefs(person.reminderPrefs);
      const wantsPush = prefs.push && person._count.pushSubscriptions > 0;
      const wantsEmail = prefs.email && emailReady() && (person.role === "admin" || emailAll);
      if (!prefs.renewals || (!wantsPush && !wantsEmail)) continue;

      const { ledger, sample } = await loadLedger(person.id, dayIn(prefs.tz));
      if (sample) continue; // the sample wallet isn't theirs
      const due = dueRenewals(ledger, prefs.lead);
      if (!due.length) continue;
      const already = new Set(
        (await db.reminderSent.findMany({ where: { userId: person.id, key: { in: due.map((d) => sentKey(d.key)) } } })).map((r) => r.key),
      );
      const fresh = due.filter((d) => !already.has(sentKey(d.key)));
      if (!fresh.length) continue;

      let delivered = false;
      if (wantsPush)
        delivered =
          (await sendPush(
            person.id,
            pushMessage(fresh, prefs.lang, (l) => plainLabel(l, prefs.lang)),
          )) > 0;
      if (wantsEmail) {
        const { subject, text } = emailMessage(fresh, prefs.lang);
        delivered = (await sendEmail(person.email, subject, text)) || delivered;
      }
      if (delivered) {
        await db.reminderSent.createMany({ data: fresh.map((d) => ({ userId: person.id, key: sentKey(d.key) })), skipDuplicates: true });
        told++;
      }
    } catch (e) {
      log.error("reminders.person.failed", { e });
    }
  }

  // The log only needs to outlive the reminder window.
  await db.reminderSent.deleteMany({ where: { sentAt: { lt: new Date(Date.now() - 60 * 86_400_000) } } });
  log.info("reminders.run", { people: people.length, told });
});
