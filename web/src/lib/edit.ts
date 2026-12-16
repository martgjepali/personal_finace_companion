// Every change a person can make to their own ledger, as pure functions:
// ledger in, new ledger out. Screens call these through the ledger store.

import type { Account, Debt, Flow, IncomeEntry, Ledger, Snapshot } from "./ledger";
import { recordCheckIn } from "./ledger";
import type { Money } from "./money";
import { addDays, occurrences, parseDay, type Recurrence } from "./recurrence";

const byDateDesc = <T extends { date: string }>(a: T, b: T) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

// ── Repeating schedule, as a form sees it ───────────────────────────────────

export type Repeat = "once" | "weekly" | "monthly" | "yearly";

/**
 * Build a rule from "repeats" and one date: the (next) due date.
 * Editing keeps the original start so past months keep their history.
 */
export function ruleFor(repeat: Repeat, date: string, keepStart?: string): Recurrence {
  const d = parseDay(date);
  const start = keepStart && keepStart < date ? keepStart : date;
  switch (repeat) {
    case "once":
      return { kind: "once", date };
    case "weekly":
      return { kind: "weekly", weekday: d.getUTCDay(), start };
    case "monthly":
      return { kind: "monthly", dayOfMonth: d.getUTCDate(), start };
    case "yearly":
      return { kind: "yearly", month: d.getUTCMonth() + 1, day: d.getUTCDate(), start };
  }
}

/** The date a form shows for a rule: the next due date from today, else the last one. */
export function dueDateOf(rule: Recurrence, today: string): string {
  if (rule.kind === "once") return rule.date;
  return occurrences(rule, today, addDays(today, 400))[0] ?? occurrences(rule, addDays(today, -800), today).at(-1) ?? rule.start;
}

export const startOf = (rule: Recurrence) => (rule.kind === "once" ? undefined : rule.start);

// ── Flows: income sources, expenses, subscriptions ──────────────────────────

export function saveFlow(ledger: Ledger, flow: Flow): Ledger {
  return { ...ledger, flows: upsert(ledger.flows, flow) };
}

/**
 * Delete a flow. Payments already logged against an income source stay in
 * the history as one-offs carrying the source's name.
 */
export function deleteFlow(ledger: Ledger, id: string): Ledger {
  const flow = ledger.flows.find((f) => f.id === id);
  if (!flow) return ledger;
  return {
    ...ledger,
    flows: ledger.flows.filter((f) => f.id !== id),
    received: ledger.received.map((r) => (r.sourceId === id ? { ...r, sourceId: null, label: flow.label } : r)),
  };
}

/** Pause stops renewals from today on; resume picks the old schedule back up. */
export function setPaused(ledger: Ledger, id: string, paused: boolean): Ledger {
  return {
    ...ledger,
    flows: ledger.flows.map((f) => {
      if (f.id !== id || f.recurrence.kind === "once") return f;
      const { end: _end, ...rest } = f.recurrence;
      void _end;
      const recurrence = paused ? { ...rest, end: addDays(ledger.today, -1) } : rest;
      return { ...f, paused: paused || undefined, recurrence };
    }),
  };
}

/** Record a payment of the bill due on `date`, made on `on` (today unless said otherwise). */
export function markPaid(ledger: Ledger, flowId: string, date: string, on: string = ledger.today): Ledger {
  return {
    ...ledger,
    flows: ledger.flows.map((f) =>
      f.id !== flowId
        ? f
        : {
            ...f,
            overdue: f.overdue?.filter((d) => d !== date),
            paid: [...(f.paid ?? []).filter((p) => p.date !== date), { date, on }],
          },
    ),
  };
}

/** Undo a payment. A due date already past goes back to overdue. */
export function markUnpaid(ledger: Ledger, flowId: string, date: string): Ledger {
  return {
    ...ledger,
    flows: ledger.flows.map((f) => {
      if (f.id !== flowId) return f;
      const overdue = date < ledger.today ? [...new Set([...(f.overdue ?? []), date])].sort() : f.overdue;
      return { ...f, overdue, paid: f.paid?.filter((p) => p.date !== date) };
    }),
  };
}

// ── Money that arrived ──────────────────────────────────────────────────────

export function saveEntry(ledger: Ledger, entry: IncomeEntry): Ledger {
  return { ...ledger, received: upsert(ledger.received, entry).sort(byDateDesc) };
}

export function deleteEntry(ledger: Ledger, id: string): Ledger {
  return { ...ledger, received: ledger.received.filter((r) => r.id !== id) };
}

// ── Accounts and check-ins ──────────────────────────────────────────────────

/** Add or edit an account's details. Balances change through check-ins. */
export function saveAccount(ledger: Ledger, account: Account): Ledger {
  return { ...ledger, accounts: upsert(ledger.accounts, account) };
}

export function deleteAccount(ledger: Ledger, id: string): Ledger {
  return { ...ledger, accounts: ledger.accounts.filter((a) => a.id !== id) };
}

function snapshots(a: Account): Snapshot[] {
  return [{ date: a.balanceDate, balance: a.balance }, ...a.history].sort(byDateDesc);
}
function fromSnapshots(a: Account, all: Snapshot[]): Account {
  const [latest, ...history] = [...all].sort(byDateDesc);
  return { ...a, balance: latest.balance, balanceDate: latest.date, history };
}

export function addCheckIn(ledger: Ledger, accountId: string, balance: Money, date: string): Ledger {
  return {
    ...ledger,
    accounts: ledger.accounts.map((a) => {
      if (a.id !== accountId) return a;
      // A check-in on the latest day (or today) goes through the usual path.
      if (date >= a.balanceDate) return recordCheckIn(a, balance, date);
      const others = snapshots(a).filter((s) => s.date !== date);
      return fromSnapshots(a, [...others, { date, balance }]);
    }),
  };
}

/** Change one check-in: its amount, and optionally its day. */
export function editCheckIn(ledger: Ledger, accountId: string, oldDate: string, balance: Money, date = oldDate): Ledger {
  return {
    ...ledger,
    accounts: ledger.accounts.map((a) => {
      if (a.id !== accountId) return a;
      const others = snapshots(a).filter((s) => s.date !== oldDate && s.date !== date);
      return fromSnapshots(a, [...others, { date, balance }]);
    }),
  };
}

/** Remove a check-in. An account always keeps at least one; delete the account instead. */
export function deleteCheckIn(ledger: Ledger, accountId: string, date: string): Ledger {
  return {
    ...ledger,
    accounts: ledger.accounts.map((a) => {
      if (a.id !== accountId) return a;
      const rest = snapshots(a).filter((s) => s.date !== date);
      return rest.length === 0 ? a : fromSnapshots(a, rest);
    }),
  };
}

// ── Debts ───────────────────────────────────────────────────────────────────

const paymentId = (debtId: string) => `${debtId}-pay`;

/** A debt and its monthly repayment move together. */
export function saveDebt(ledger: Ledger, debt: Debt): Ledger {
  const existing = ledger.flows.find((f) => f.debtId === debt.id);
  const keep = existing && existing.recurrence.kind !== "once" ? existing.recurrence.start : undefined;
  const day = Math.min(28, Math.max(1, debt.dueDay));
  const next = dueOnDay(ledger.today, day);
  const payment: Flow = {
    id: existing?.id ?? paymentId(debt.id),
    kind: "debt",
    debtId: debt.id,
    label: debt.label,
    amount: debt.minPayment,
    recurrence: { kind: "monthly", dayOfMonth: debt.dueDay, start: keep && keep < next ? keep : next },
    icon: debt.icon,
    hue: debt.hue,
    overdue: existing?.overdue,
    paid: existing?.paid,
  };
  return {
    ...ledger,
    debts: upsert(ledger.debts, debt),
    flows: debt.currentBalance.minor > 0 ? upsert(ledger.flows, payment) : ledger.flows.filter((f) => f.debtId !== debt.id),
  };
}

export function deleteDebt(ledger: Ledger, id: string): Ledger {
  return { ...ledger, debts: ledger.debts.filter((d) => d.id !== id), flows: ledger.flows.filter((f) => f.debtId !== id) };
}

function dueOnDay(today: string, day: number): string {
  const candidate = `${today.slice(0, 8)}${String(day).padStart(2, "0")}`;
  if (candidate >= today) return candidate;
  const d = parseDay(today);
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, day));
  return m.toISOString().slice(0, 10);
}

// ── Exchange rate ───────────────────────────────────────────────────────────

/** Record today's EUR → ALL rate. Older rates are kept for the record, newest first. */
export function setRate(ledger: Ledger, rateMicros: number, date: string): Ledger {
  const others = ledger.rates.filter((r) => !(r.base === "EUR" && r.quote === "ALL" && r.effectiveDate === date));
  return { ...ledger, rates: [{ base: "EUR", quote: "ALL", rateMicros, effectiveDate: date }, ...others] };
}

// ── Bulk ────────────────────────────────────────────────────────────────────

/** Rows from a CSV import: money in becomes received one-offs, money out becomes paid one-off expenses. */
export function addImported(ledger: Ledger, rows: { date: string; description: string; amount: Money }[], newId: () => string): Ledger {
  let next = ledger;
  for (const raw of rows) {
    const r = { ...raw, description: raw.description.trim().slice(0, 120) };
    if (r.amount.minor >= 0) {
      next = saveEntry(next, { id: newId(), sourceId: null, label: r.description, date: r.date, amount: r.amount });
    } else {
      next = saveFlow(next, {
        id: newId(),
        kind: "expense",
        category: "other",
        label: r.description,
        amount: { ...r.amount, minor: -r.amount.minor },
        recurrence: { kind: "once", date: r.date },
        icon: "circle-dollar-sign",
        hue: "sky",
        paid: [{ date: r.date, on: r.date }],
      });
    }
  }
  return next;
}
