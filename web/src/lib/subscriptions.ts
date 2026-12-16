// Subscription maths: what each costs per month and per year, and when it renews.
import type { Flow, Ledger } from "./ledger";
import type { Currency, Money } from "./money";
import { convert, money } from "./money";
import { addDays, daysBetween, occurrences, type Recurrence } from "./recurrence";

/** How many times a cycle bills in a year. */
function perYear(r: Recurrence): number {
  switch (r.kind) {
    case "weekly":
      return 52;
    case "monthly":
      return 12;
    case "yearly":
      return 1;
    case "once":
      return 0;
  }
}

export function yearlyCost(flow: Flow, to: Currency, ledger: Pick<Ledger, "rates">): Money {
  return money(convert(flow.amount, to, ledger.rates).minor * perYear(flow.recurrence), to);
}

/** Average monthly cost, rounded to the nearest minor unit. */
export function monthlyCost(flow: Flow, to: Currency, ledger: Pick<Ledger, "rates">): Money {
  return money(Math.round(yearlyCost(flow, to, ledger).minor / 12), to);
}

export interface Renewal {
  next: string;
  days: number;
  /** Share of the current billing cycle already used, 0–1. */
  elapsed: number;
}

/** Next renewal on or after today, or null if it no longer renews. */
export function renewal(flow: Flow, today: string): Renewal | null {
  const next = occurrences(flow.recurrence, today, addDays(today, 400))[0];
  if (!next) return null;
  const prev = occurrences(flow.recurrence, addDays(today, -400), addDays(today, -1)).at(-1);
  const span = prev ? daysBetween(prev, next) : 0;
  const elapsed = span > 0 ? Math.min(1, Math.max(0, daysBetween(prev!, today) / span)) : 0;
  return { next, days: daysBetween(today, next), elapsed };
}

export const activeSubscriptions = (ledger: Ledger) => ledger.flows.filter((f) => f.kind === "subscription" && !f.paused);
export const pausedSubscriptions = (ledger: Ledger) => ledger.flows.filter((f) => f.kind === "subscription" && f.paused);

/** Only plain https links are opened; anything else is treated as missing. */
export function safeCancelUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
