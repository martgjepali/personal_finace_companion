import type { Currency, ExchangeRate, Money } from "./money";
import { convert, money, sum } from "./money";
import type { Recurrence } from "./recurrence";
import { addDays, daysBetween, occurrences } from "./recurrence";
import { activeSubscriptions, monthlyCost } from "./subscriptions";
import type { Trophies } from "./trophies";

export type Hue = "lime" | "peri" | "coral" | "mint" | "sky" | "apricot";

export type FlowKind = "income" | "expense" | "subscription" | "debt";

export interface Account {
  id: string;
  name: string; // i18n key in demo data; user text in real data
  type: "cash" | "bank" | "card" | "savings";
  balance: Money; // latest check-in
  balanceDate: string;
  icon: string;
  hue: Hue;
  /** Earlier check-ins, newest first, not including the latest one. */
  history: Snapshot[];
}

/** A balance the user entered, and the day it was true. */
export interface Snapshot {
  date: string;
  balance: Money;
}

export interface Flow {
  id: string;
  kind: FlowKind;
  label: string;
  amount: Money; // always positive; direction comes from kind
  recurrence: Recurrence;
  icon: string;
  hue: Hue;
  /** Variable day-to-day spending: counted in the forecast, kept off the timeline. */
  budget?: boolean;
  /** Past due dates that have not been marked paid. */
  overdue?: string[];
  /** Spending category for expenses (subscriptions are their own category). */
  category?: "home" | "bills" | "groceries" | "other";
  /** Subscriptions: where the user goes to cancel (https only). */
  cancelUrl?: string;
  /** Subscriptions: kept on file but not renewing (its recurrence has ended). */
  paused?: boolean;
  /** Due dates the user marked paid, and the day they did it. */
  paid?: { date: string; on: string }[];
  /** Debt payments: the debt this repayment belongs to. */
  debtId?: string;
}

export interface Debt {
  id: string;
  label: string;
  originalPrincipal: Money;
  currentBalance: Money;
  rateBp: number; // yearly interest, basis points (690 = 6.90%)
  minPayment: Money;
  dueDay: number;
  icon: string;
  hue: Hue;
}

/** A payment that actually arrived. */
export interface IncomeEntry {
  id: string;
  /** The income source (a Flow of kind "income"); null for a one-off. */
  sourceId: string | null;
  label?: string; // for one-offs: i18n key in demo data, user text in real data
  date: string;
  amount: Money;
}

export interface Ledger {
  today: string;
  received: IncomeEntry[];
  accounts: Account[];
  flows: Flow[];
  debts: Debt[];
  rates: ExchangeRate[];
  trophies: Trophies;
}

export interface Occurrence {
  key: string;
  flow: Flow;
  date: string;
  overdue: boolean;
  signed: Money; // + for income, − otherwise, in display currency
}

export interface ForecastPoint {
  date: string;
  balance: number; // minor units, display currency
}

export const STALE_AFTER_DAYS = 14;
/** Income logged up to this many days before it was due counts as that payment. */
const EARLY_DAYS = 6;

function signedIn(flow: Flow, to: Currency, rates: ExchangeRate[]): Money {
  const m = convert(flow.amount, to, rates);
  return money(flow.kind === "income" ? m.minor : -m.minor, to);
}

export function totalCash(ledger: Ledger, to: Currency): Money {
  return sum(
    ledger.accounts.map((a) => a.balance),
    to,
    ledger.rates,
  );
}

export function upcoming(ledger: Ledger, days: number, to: Currency): Occurrence[] {
  const end = addDays(ledger.today, days);
  const list: Occurrence[] = [];
  for (const flow of ledger.flows) {
    const done = new Set((flow.paid ?? []).map((p) => p.date));
    // Pay logged a few days early stands for the payment it was: don't count it twice.
    const early =
      flow.kind === "income" ? ledger.received.filter((r) => r.sourceId === flow.id && r.date <= ledger.today).map((r) => r.date) : [];
    for (const date of flow.overdue ?? []) {
      list.push({ key: `${flow.id}:${date}`, flow, date, overdue: true, signed: signedIn(flow, to, ledger.rates) });
    }
    for (const date of occurrences(flow.recurrence, ledger.today, end)) {
      if (done.has(date)) continue; // paid early
      const covered = early.findIndex((d) => d <= date && daysBetween(d, date) <= EARLY_DAYS);
      if (covered >= 0) {
        early.splice(covered, 1);
        continue;
      }
      list.push({ key: `${flow.id}:${date}`, flow, date, overdue: false, signed: signedIn(flow, to, ledger.rates) });
    }
  }
  return list.sort((a, b) => (a.date === b.date ? a.flow.kind.localeCompare(b.flow.kind) : a.date.localeCompare(b.date)));
}

export function forecast(ledger: Ledger, days: number, to: Currency) {
  const occ = upcoming(ledger, days, to);
  const byDay = new Map<string, number>();
  for (const o of occ) {
    // Overdue items are expected to be settled today.
    const day = o.overdue ? ledger.today : o.date;
    byDay.set(day, (byDay.get(day) ?? 0) + o.signed.minor);
  }
  let balance = totalCash(ledger, to).minor;
  const points: ForecastPoint[] = [];
  for (let i = 0; i <= days; i++) {
    const date = addDays(ledger.today, i);
    balance += byDay.get(date) ?? 0;
    points.push({ date, balance });
  }
  const lowest = points.reduce((lo, p) => (p.balance < lo.balance ? p : lo), points[0]);
  const moneyIn = occ.filter((o) => o.signed.minor > 0).reduce((a, o) => a + o.signed.minor, 0);
  const moneyOut = occ.filter((o) => o.signed.minor < 0).reduce((a, o) => a - o.signed.minor, 0);
  return {
    points,
    occurrences: occ,
    lowest: { date: lowest.date, balance: money(lowest.balance, to) },
    moneyIn: money(moneyIn, to),
    moneyOut: money(moneyOut, to),
  };
}

/** Same figure as the Subscriptions screen: active subscriptions, each rounded to a monthly cost. */
export function monthlySubscriptions(ledger: Ledger, to: Currency): Money {
  return money(
    activeSubscriptions(ledger).reduce((acc, f) => acc + monthlyCost(f, to, ledger).minor, 0),
    to,
  );
}

export function debtSummary(ledger: Ledger, to: Currency) {
  const balance = sum(
    ledger.debts.map((d) => d.currentBalance),
    to,
    ledger.rates,
  );
  const original = sum(
    ledger.debts.map((d) => d.originalPrincipal),
    to,
    ledger.rates,
  );
  const paidPct = original.minor > 0 ? Math.round((1 - balance.minor / original.minor) * 100) : 0;
  return { balance, paidPct, count: ledger.debts.length };
}

export function staleAccounts(ledger: Ledger) {
  return ledger.accounts
    .map((a) => ({ account: a, age: daysBetween(a.balanceDate, ledger.today) }))
    .filter((x) => x.age > STALE_AFTER_DAYS);
}

export interface CheckIn {
  account: Account;
  date: string;
  balance: Money;
  /** Change since the account's previous check-in; null for its first. */
  change: Money | null;
  previousDate: string | null;
}

/** Every check-in across accounts, newest first. */
export function checkIns(ledger: Ledger): CheckIn[] {
  const out: CheckIn[] = [];
  for (const a of ledger.accounts) {
    const all: Snapshot[] = [{ date: a.balanceDate, balance: a.balance }, ...a.history];
    all.forEach((snap, i) => {
      const prev = all[i + 1];
      out.push({
        account: a,
        date: snap.date,
        balance: snap.balance,
        change: prev ? { minor: snap.balance.minor - prev.balance.minor, currency: snap.balance.currency } : null,
        previousDate: prev?.date ?? null,
      });
    });
  }
  return out.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
}

/** Record a new balance: the old latest moves into history. Same day replaces. */
export function recordCheckIn(account: Account, balance: Money, date: string): Account {
  if (balance.currency !== account.balance.currency) throw new Error("Check-in currency must match the account");
  const history =
    account.balanceDate === date ? account.history : [{ date: account.balanceDate, balance: account.balance }, ...account.history];
  return { ...account, balance, balanceDate: date, history };
}

export const monthOf = (day: string) => day.slice(0, 7);

/** Received income per month, in one currency. Months are "YYYY-MM". */
export function incomeByMonth(ledger: Ledger, months: string[], to: Currency): Money[] {
  return months.map((m) =>
    sum(
      ledger.received.filter((r) => monthOf(r.date) === m).map((r) => r.amount),
      to,
      ledger.rates,
    ),
  );
}

export interface Expected {
  flow: Flow;
  date: string;
}

/** Income due later this month (from today on) that hasn't been logged yet. */
export function expectedThisMonth(ledger: Ledger): Expected[] {
  const month = monthOf(ledger.today);
  const monthEnd = addDays(`${addMonthsTo(month, 1)}-01`, -1);
  const out: Expected[] = [];
  for (const flow of ledger.flows.filter((f) => f.kind === "income")) {
    const logged = ledger.received.some((r) => r.sourceId === flow.id && monthOf(r.date) === month);
    if (logged) continue;
    for (const date of occurrences(flow.recurrence, ledger.today, monthEnd)) out.push({ flow, date });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Add a received payment, newest first. */
export function logIncome(ledger: Ledger, entry: IncomeEntry): Ledger {
  return { ...ledger, received: [entry, ...ledger.received].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)) };
}

function addMonthsTo(yyyyMm: string, n: number) {
  const [y, m] = yyyyMm.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

/**
 * The money there is now: the last count of the main account, plus what was logged since then
 * (income received in, bills paid out). Money isn't tied to an account, so the main one carries it
 * until the next count.
 */
export function settle(ledger: Ledger): Ledger {
  const [main, ...rest] = ledger.accounts;
  if (!main) return ledger;
  const to = main.balance.currency;
  const since = (day: string) => day >= main.balanceDate && day <= ledger.today;
  const received = ledger.received.filter((r) => since(r.date)).reduce((acc, r) => acc + convert(r.amount, to, ledger.rates).minor, 0);
  const paid = ledger.flows
    .filter((f) => f.kind !== "income")
    .flatMap((f) => (f.paid ?? []).filter((p) => since(p.on)).map(() => convert(f.amount, to, ledger.rates).minor))
    .reduce((acc, m) => acc + m, 0);
  const delta = received - paid;
  return delta ? { ...ledger, accounts: [{ ...main, balance: money(main.balance.minor + delta, to) }, ...rest] } : ledger;
}

export interface MonthSummary {
  /** Income received this month, up to today. */
  cameIn: Money;
  /** Bills, subscriptions, debt payments and one-off spending paid this month. */
  wentOut: Money;
  /** Still expected from tomorrow (and today, if not logged yet) to the end of the month. */
  stillIn: Money;
  stillOut: Money;
  /** The balance the month should end on, if everything goes as planned. */
  endBalance: Money;
  monthEnd: string;
}

/** This month at a glance: what already happened, what is still to come, and where it should end. */
export function monthSummary(ledger: Ledger, to: Currency): MonthSummary {
  const month = monthOf(ledger.today);
  const monthEnd = addDays(`${addMonthsTo(month, 1)}-01`, -1);
  const cameIn = sum(
    ledger.received.filter((r) => monthOf(r.date) === month && r.date <= ledger.today).map((r) => r.amount),
    to,
    ledger.rates,
  );
  const wentOut = sum(
    ledger.flows
      .filter((f) => f.kind !== "income")
      .flatMap((f) => (f.paid ?? []).filter((p) => monthOf(p.on) === month && p.on <= ledger.today).map(() => f.amount)),
    to,
    ledger.rates,
  );
  const rest = forecast(ledger, daysBetween(ledger.today, monthEnd), to);
  return {
    cameIn,
    wentOut,
    stillIn: rest.moneyIn,
    stillOut: rest.moneyOut,
    endBalance: money(rest.points.at(-1)!.balance, to),
    monthEnd,
  };
}
