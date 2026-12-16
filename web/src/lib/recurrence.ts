// One recurrence utility for every recurring item: income, expenses,
// subscriptions and debt payments. Dates are UTC calendar days ("YYYY-MM-DD").

export type Recurrence =
  | { kind: "once"; date: string }
  | { kind: "weekly"; weekday: number; start: string; end?: string } // 0 = Sunday
  | { kind: "monthly"; dayOfMonth: number; start: string; end?: string }
  | { kind: "yearly"; month: number; day: number; start: string; end?: string }; // month 1–12

const DAY_MS = 86_400_000;

export function toDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseDay(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

export function addDays(s: string, n: number): string {
  return toDay(new Date(parseDay(s).getTime() + n * DAY_MS));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / DAY_MS);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Every occurrence of `rule` within [from, to], inclusive. */
export function occurrences(rule: Recurrence, from: string, to: string): string[] {
  const out: string[] = [];
  if (rule.kind === "once") {
    if (rule.date >= from && rule.date <= to) out.push(rule.date);
    return out;
  }
  const start = rule.start > from ? rule.start : from;
  const end = rule.end && rule.end < to ? rule.end : to;
  if (start > end) return out;

  if (rule.kind === "weekly") {
    let d = parseDay(start);
    const offset = (rule.weekday - d.getUTCDay() + 7) % 7;
    d = new Date(d.getTime() + offset * DAY_MS);
    while (toDay(d) <= end) {
      out.push(toDay(d));
      d = new Date(d.getTime() + 7 * DAY_MS);
    }
    return out;
  }

  const s = parseDay(start);
  let year = s.getUTCFullYear();
  let month = s.getUTCMonth();
  // Walk month by month; clamp day 29–31 to the month's last day.
  for (let i = 0; i < 600; i++) {
    let candidate: string | null = null;
    if (rule.kind === "monthly") {
      const day = Math.min(rule.dayOfMonth, daysInMonth(year, month));
      candidate = toDay(new Date(Date.UTC(year, month, day)));
    } else if (month === rule.month - 1) {
      const day = Math.min(rule.day, daysInMonth(year, month));
      candidate = toDay(new Date(Date.UTC(year, month, day)));
    }
    if (candidate) {
      if (candidate > end) break;
      if (candidate >= start) out.push(candidate);
    }
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    if (toDay(new Date(Date.UTC(year, month, 1))) > end) break;
  }
  return out;
}
