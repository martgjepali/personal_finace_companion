import { describe, expect, it } from "vitest";
import { demoLedger } from "./demo-ledger";
import { DEFAULT_REMINDERS, dayIn, dueRenewals, emailMessage, pushMessage, readReminderPrefs } from "./reminders";
import { activeSubscriptions, renewal } from "./subscriptions";

const ledger = demoLedger(new Date(2026, 11, 16));

describe("reminder prefs", () => {
  it("fills missing or bad values with the defaults", () => {
    expect(readReminderPrefs(null)).toEqual(DEFAULT_REMINDERS);
    expect(readReminderPrefs({ lead: 7, push: true })).toMatchObject({ lead: 7, push: true, renewals: true });
    expect(readReminderPrefs({ lead: 5 })).toEqual(DEFAULT_REMINDERS);
    expect(readReminderPrefs({ ...DEFAULT_REMINDERS, tz: "Not/AZone" }).tz).toBe("Europe/Tirane");
  });

  it("reads the calendar day in a time zone", () => {
    const late = new Date("2026-12-16T23:30:00Z");
    expect(dayIn("Europe/Tirane", late)).toBe("2026-12-17");
    expect(dayIn("America/New_York", late)).toBe("2026-12-16");
  });
});

describe("dueRenewals", () => {
  const subs = activeSubscriptions(ledger).map((f) => ({ f, r: renewal(f, ledger.today)! }));

  it("lists active subscriptions renewing within the window, soonest first", () => {
    const due = dueRenewals(ledger, 7);
    const expected = subs.filter(({ r }) => r.days <= 7);
    expect(due.map((d) => d.key).sort()).toEqual(expected.map(({ f, r }) => `${f.id}:${r.next}`).sort());
    expect(due.map((d) => d.date)).toEqual([...due.map((d) => d.date)].sort());
    for (const d of due) expect(d.days).toBeLessThanOrEqual(7);
  });

  it("never includes paused subscriptions or ones already paid", () => {
    const first = subs.sort((a, b) => a.r.days - b.r.days)[0];
    const paused = { ...ledger, flows: ledger.flows.map((f) => (f.id === first.f.id ? { ...f, paused: true } : f)) };
    expect(dueRenewals(paused, 30).some((d) => d.key.startsWith(`${first.f.id}:`))).toBe(false);
    const paid = {
      ...ledger,
      flows: ledger.flows.map((f) => (f.id === first.f.id ? { ...f, paid: [{ date: first.r.next, on: ledger.today }] } : f)),
    };
    expect(dueRenewals(paid, 30).some((d) => d.key === `${first.f.id}:${first.r.next}`)).toBe(false);
  });

  it("finds nothing in an empty wallet", () => {
    expect(dueRenewals({ ...ledger, flows: [] }, 7)).toEqual([]);
  });
});

describe("messages", () => {
  const due = [
    { key: "a:2026-12-17", label: "Music", date: "2026-12-17", days: 1, amount: { minor: 99_900, currency: "ALL" as const } },
    { key: "b:2026-12-19", label: "Cloud", date: "2026-12-19", days: 3, amount: { minor: 299, currency: "EUR" as const } },
  ];

  it("notifications name each renewal with its amount and when", () => {
    const m = pushMessage(due, "en");
    expect(m.title).toBe("2 subscriptions renew soon");
    expect(m.body).toContain("Music");
    expect(m.body).toContain("tomorrow");
    expect(m.body).toContain("in 3 days");
    expect(pushMessage(due.slice(0, 1), "sq").body).toContain("nesër");
  });

  it("emails say only how many and when: no names or amounts", () => {
    const { subject, text } = emailMessage(due, "en");
    expect(subject).toBe("2 subscriptions renew soon");
    expect(text).toContain("tomorrow");
    for (const word of ["Music", "Cloud", "999", "2.99", "2,99"]) expect(text).not.toContain(word);
  });
});
