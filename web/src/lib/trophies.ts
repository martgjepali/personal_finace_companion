// The Trophy Room. Trophies are data: each has a code, an icon, a tier and a
// criteria key, and a pure function measures progress from the ledger.
// They reward care (logging, planning, paying on time, reducing debt, saving),
// never spending, and nothing here can be lost or broken by a missed day:
// once unlocked, a trophy keeps its date even if the numbers later move.

import type { Ledger } from "./ledger";
import type { Money } from "./money";
import { sum } from "./money";
import { addDays } from "./recurrence";
import { activeSubscriptions } from "./subscriptions";

export type Tier = "bronze" | "silver" | "gold";

export type Criteria =
  "firstAccount" | "incomeLogged" | "onTime" | "renewalReview" | "debtDown25" | "debtDown50" | "debtDown100" | "savingsGoal" | "cleanBooks";

export interface TrophyDef {
  /** Stable id, also the i18n key under trophy.items.* */
  code: string;
  icon: string;
  tier: Tier;
  criteria: Criteria;
}

/** The trophy state a person owns, saved with the ledger. */
export interface Trophies {
  /** Trophy code → the day it was unlocked. */
  unlocked: Record<string, string>;
  /** Rainy Day: the savings balance the person is building towards. */
  goal?: Money;
  /** Renewal Radar: the day every active subscription was last reviewed in one go. */
  reviewedAt?: string;
}

export const TROPHIES: TrophyDef[] = [
  { code: "firstMap", icon: "map", tier: "bronze", criteria: "firstAccount" },
  { code: "incomeLogged", icon: "arrow-down-left", tier: "bronze", criteria: "incomeLogged" },
  { code: "renewalRadar", icon: "radar", tier: "bronze", criteria: "renewalReview" },
  { code: "debtSlayer25", icon: "swords", tier: "bronze", criteria: "debtDown25" },
  { code: "onTimeHero", icon: "calendar-check", tier: "silver", criteria: "onTime" },
  { code: "cleanBooks", icon: "book-check", tier: "silver", criteria: "cleanBooks" },
  { code: "debtSlayer50", icon: "swords", tier: "silver", criteria: "debtDown50" },
  { code: "rainyDay", icon: "umbrella", tier: "gold", criteria: "savingsGoal" },
  { code: "debtSlayer100", icon: "swords", tier: "gold", criteria: "debtDown100" },
];

export const INCOME_TARGET = 10;
export const ON_TIME_TARGET = 10;
export const CLEAN_BOOKS_DAYS = 30;

/** How far along a trophy is. For Rainy Day the numbers are minor units in the goal's currency. */
export interface Progress {
  value: number;
  target: number;
  /** Set when the trophy needs something from the person before it can count (a goal, an account, a debt). */
  needs?: "goal" | "account" | "debt" | "subscription";
}

/** Bills marked paid on or before their due date. */
export function paidOnTime(ledger: Ledger): number {
  let n = 0;
  for (const f of ledger.flows) {
    if (f.kind === "income") continue;
    for (const p of f.paid ?? []) if (p.on <= p.date) n++;
  }
  return n;
}

/** The biggest share any one debt has been paid down, in whole percent (0–100). */
export function bestDebtReduction(ledger: Ledger): number {
  let best = 0;
  for (const d of ledger.debts) {
    const start = d.originalPrincipal.minor;
    if (start <= 0) continue;
    const left = Math.max(0, Math.min(start, d.currentBalance.minor));
    best = Math.max(best, Math.floor(((start - left) * 100) / start));
  }
  return best;
}

/** Savings accounts added up in the goal's currency. */
export function savingsTotal(ledger: Ledger, goal: Money): Money {
  return sum(
    ledger.accounts.filter((a) => a.type === "savings").map((a) => a.balance),
    goal.currency,
    ledger.rates,
  );
}

/** Accounts whose latest balance is no older than 30 days. */
export function freshAccounts(ledger: Ledger): number {
  const since = addDays(ledger.today, -CLEAN_BOOKS_DAYS);
  return ledger.accounts.filter((a) => a.balanceDate >= since).length;
}

export function progress(def: TrophyDef, ledger: Ledger): Progress {
  const t = ledger.trophies;
  switch (def.criteria) {
    case "firstAccount":
      return { value: Math.min(1, ledger.accounts.length), target: 1 };
    case "incomeLogged":
      return { value: Math.min(INCOME_TARGET, ledger.received.length), target: INCOME_TARGET };
    case "onTime":
      return { value: Math.min(ON_TIME_TARGET, paidOnTime(ledger)), target: ON_TIME_TARGET };
    case "renewalReview": {
      const subs = activeSubscriptions(ledger).length;
      return { value: t.reviewedAt ? 1 : 0, target: 1, needs: !t.reviewedAt && subs === 0 ? "subscription" : undefined };
    }
    case "debtDown25":
    case "debtDown50":
    case "debtDown100": {
      const target = def.criteria === "debtDown25" ? 25 : def.criteria === "debtDown50" ? 50 : 100;
      return { value: Math.min(target, bestDebtReduction(ledger)), target, needs: ledger.debts.length ? undefined : "debt" };
    }
    case "savingsGoal": {
      if (!t.goal || t.goal.minor <= 0) return { value: 0, target: 1, needs: "goal" };
      const have = savingsTotal(ledger, t.goal).minor;
      return { value: Math.max(0, Math.min(t.goal.minor, have)), target: t.goal.minor };
    }
    case "cleanBooks": {
      const all = ledger.accounts.length;
      return all ? { value: freshAccounts(ledger), target: all } : { value: 0, target: 1, needs: "account" };
    }
  }
}

/** Rainy Day needs more than reaching the goal: the spec says "above". Everything else counts at its target. */
function earned(def: TrophyDef, ledger: Ledger): boolean {
  const p = progress(def, ledger);
  if (p.needs) return false;
  if (def.criteria === "savingsGoal") return savingsTotal(ledger, ledger.trophies.goal!).minor > ledger.trophies.goal!.minor;
  return p.value >= p.target;
}

/** Codes of trophies earned now that are not unlocked yet. */
export function newlyEarned(ledger: Ledger): string[] {
  return TROPHIES.filter((d) => !ledger.trophies.unlocked[d.code] && earned(d, ledger)).map((d) => d.code);
}

/** Stamp any newly earned trophies with today's date. Returns the same ledger when nothing changed. */
export function awardTrophies(ledger: Ledger): { ledger: Ledger; codes: string[] } {
  const codes = newlyEarned(ledger);
  if (!codes.length) return { ledger, codes };
  const unlocked = { ...ledger.trophies.unlocked };
  for (const c of codes) unlocked[c] = ledger.today;
  return { ledger: { ...ledger, trophies: { ...ledger.trophies, unlocked } }, codes };
}

export function unlockedCount(ledger: Ledger): number {
  return TROPHIES.filter((d) => ledger.trophies.unlocked[d.code]).length;
}

export function setGoal(ledger: Ledger, goal: Money | undefined): Ledger {
  return { ...ledger, trophies: { ...ledger.trophies, goal } };
}

export function markReviewed(ledger: Ledger): Ledger {
  return { ...ledger, trophies: { ...ledger.trophies, reviewedAt: ledger.today } };
}
