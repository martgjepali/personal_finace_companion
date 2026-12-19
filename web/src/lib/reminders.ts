// Subscription renewal reminders: who wants what, and which renewals are due.
// Pure functions only (the daily job in src/app/api/jobs/reminders sends them).
import { z } from "zod";
import type { Ledger } from "./ledger";
import { formatMoney, type Money } from "./money";
import { addDays, daysBetween } from "./recurrence";
import { activeSubscriptions, renewal } from "./subscriptions";

export const REMINDER_LEAD = [1, 3, 7] as const;

export const reminderPrefsSchema = z.object({
  /** Remind me before a subscription renews. */
  renewals: z.boolean(),
  /** How many days before. */
  lead: z.union([z.literal(1), z.literal(3), z.literal(7)]),
  /** Notifications on devices that allowed them. */
  push: z.boolean(),
  /** An email too (only delivered where the email service allows it). */
  email: z.boolean(),
  /** Language and time zone of the reminders (the calendar day follows the zone). */
  lang: z.enum(["en", "sq"]),
  tz: z.string().min(1).max(64),
});
export type ReminderPrefs = z.infer<typeof reminderPrefsSchema>;

export const DEFAULT_REMINDERS: ReminderPrefs = { renewals: true, lead: 3, push: false, email: false, lang: "en", tz: "Europe/Tirane" };

/** Stored prefs, with anything missing or malformed replaced by the defaults. */
export function readReminderPrefs(raw: unknown): ReminderPrefs {
  const parsed = reminderPrefsSchema.partial().safeParse(raw ?? {});
  const p = { ...DEFAULT_REMINDERS, ...(parsed.success ? parsed.data : {}) };
  return validZone(p.tz) ? p : { ...p, tz: DEFAULT_REMINDERS.tz };
}

export function validZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day (YYYY-MM-DD) in a time zone. */
export function dayIn(tz: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export interface DueRenewal {
  /** Flow id + renewal date: what "already reminded" is tracked by. */
  key: string;
  label: string;
  date: string;
  days: number;
  amount: Money;
}

/**
 * Active subscriptions renewing between today and `lead` days from now. Reminding on any day of
 * the window (not only exactly `lead` days ahead) means a missed run or a late setting change still
 * gets a reminder; the job's sent-log makes sure each renewal is announced once.
 */
export function dueRenewals(ledger: Ledger, lead: number): DueRenewal[] {
  const last = addDays(ledger.today, lead);
  const due: DueRenewal[] = [];
  for (const flow of activeSubscriptions(ledger)) {
    const r = renewal(flow, ledger.today);
    if (!r || r.next > last) continue;
    if ((flow.paid ?? []).some((p) => p.date === r.next)) continue; // already paid
    due.push({
      key: `${flow.id}:${r.next}`,
      label: flow.label,
      date: r.next,
      days: daysBetween(ledger.today, r.next),
      amount: flow.amount,
    });
  }
  return due.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}

const WORDS = {
  en: {
    title: (n: number) => (n === 1 ? "A subscription renews soon" : `${n} subscriptions renew soon`),
    when: (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`),
    line: (label: string, amount: string, when: string) => `${label}: ${amount}, ${when}`,
    emailSubject: (n: number) => (n === 1 ? "A subscription renews soon" : `${n} subscriptions renew soon`),
    emailCount: (n: number, first: string) =>
      n === 1 ? `One of your subscriptions renews ${first}.` : `${n} of your subscriptions renew, the first ${first}.`,
    emailOpen: "Open Finance Companion to see which ones, or to cancel one in time.",
    emailWhy: "You get this because subscription reminders by email are on in Settings → Reminders.",
  },
  sq: {
    title: (n: number) => (n === 1 ? "Një abonim rinovohet së shpejti" : `${n} abonime rinovohen së shpejti`),
    when: (days: number) => (days === 0 ? "sot" : days === 1 ? "nesër" : `pas ${days} ditësh`),
    line: (label: string, amount: string, when: string) => `${label}: ${amount}, ${when}`,
    emailSubject: (n: number) => (n === 1 ? "Një abonim rinovohet së shpejti" : `${n} abonime rinovohen së shpejti`),
    emailCount: (n: number, first: string) =>
      n === 1 ? `Një nga abonimet e tua rinovohet ${first}.` : `${n} nga abonimet e tua rinovohen, i pari ${first}.`,
    emailOpen: "Hap Finance Companion për të parë cilat, ose për të anuluar një në kohë.",
    emailWhy: "E merr këtë sepse kujtesat me email për abonimet janë ndezur te Cilësimet → Kujtesat.",
  },
} as const;

/** A device notification: names and amounts are fine here (Web Push is end-to-end encrypted). */
export function pushMessage(due: DueRenewal[], lang: "en" | "sq", label: (l: string) => string = (l) => l) {
  const w = WORDS[lang];
  const lines = due.map((d) => w.line(label(d.label), formatMoney(d.amount, lang), w.when(d.days)));
  return { title: w.title(due.length), body: lines.slice(0, 4).join("\n") + (lines.length > 4 ? "\n…" : ""), url: "/subscriptions" };
}

/**
 * An email: only how many and when, no names or amounts, because the email service keeps a copy
 * of every message it sends.
 */
export function emailMessage(due: DueRenewal[], lang: "en" | "sq") {
  const w = WORDS[lang];
  const first = w.when(due[0]?.days ?? 0);
  const text = [w.emailCount(due.length, first), w.emailOpen, "", w.emailWhy].join("\n");
  return { subject: w.emailSubject(due.length), text };
}
