// The ledger lives on this device only (localStorage, key "pfc.ledger").
// Stored data is treated as untrusted: anything malformed is dropped on load,
// so a hand-edited or corrupted entry can't break the app.

import type { Account, Debt, Flow, Hue, IncomeEntry, Ledger, Snapshot } from "./ledger";
import type { Currency, ExchangeRate, Money } from "./money";
import type { Recurrence } from "./recurrence";
import type { Trophies } from "./trophies";

export const LEDGER_STORAGE_KEY = "pfc.ledger";
export const STORE_VERSION = 1;

/** "sample": the built-in demo, regenerated each visit until the person edits it. */
export type Source = "sample" | "own";

interface Stored {
  version: number;
  source: Source;
  data: Omit<Ledger, "today">;
}

/** A fresh, empty wallet. Keeps a starting EUR → ALL rate so totals can convert. */
export function emptyLedger(today: string): Ledger {
  return {
    today,
    received: [],
    accounts: [],
    flows: [],
    debts: [],
    rates: [{ base: "EUR", quote: "ALL", rateMicros: 97_400_000, effectiveDate: today }],
    trophies: { unlocked: {} },
  };
}

export function serialize(ledger: Ledger, source: Source): string {
  const { today: _today, ...data } = ledger;
  void _today;
  const stored: Stored = { version: STORE_VERSION, source, data };
  return JSON.stringify(stored);
}

/** Read stored data back. Returns null when there is nothing usable. */
export function deserialize(raw: string | null, today: string): { ledger: Ledger; source: Source } | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(parsed) || parsed.version !== STORE_VERSION || !isObj(parsed.data)) return null;
  const d = parsed.data;
  const base = emptyLedger(today);
  const rates = list(d.rates, rate);
  return {
    source: parsed.source === "sample" ? "sample" : "own",
    ledger: {
      today,
      received: list(d.received, entry),
      accounts: list(d.accounts, account),
      flows: list(d.flows, flow),
      debts: list(d.debts, debt),
      rates: rates.length ? rates : base.rates,
      trophies: trophies(d.trophies),
    },
  };
}

// ── Shape checks ────────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown): v is number => Number.isSafeInteger(v);
const str = (v: unknown, max = 200): v is string => typeof v === "string" && v.length <= max;
const day = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const HUES: Hue[] = ["lime", "peri", "coral", "mint", "sky", "apricot"];
const hue = (v: unknown): v is Hue => HUES.includes(v as Hue);
const currency = (v: unknown): v is Currency => v === "ALL" || v === "EUR";

function list<T>(v: unknown, check: (x: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  return v.map(check).filter((x): x is T => x !== null);
}

function moneyOf(v: unknown): Money | null {
  return isObj(v) && int(v.minor) && currency(v.currency) ? { minor: v.minor, currency: v.currency } : null;
}

function rate(v: unknown): ExchangeRate | null {
  if (!isObj(v) || !currency(v.base) || !currency(v.quote) || !int(v.rateMicros) || (v.rateMicros as number) <= 0 || !day(v.effectiveDate))
    return null;
  return { base: v.base, quote: v.quote, rateMicros: v.rateMicros as number, effectiveDate: v.effectiveDate };
}

function recurrence(v: unknown): Recurrence | null {
  if (!isObj(v)) return null;
  const end = day(v.end) ? { end: v.end } : {};
  if (v.kind === "once" && day(v.date)) return { kind: "once", date: v.date };
  if (!day(v.start)) return null;
  if (v.kind === "weekly" && int(v.weekday) && v.weekday >= 0 && v.weekday <= 6)
    return { kind: "weekly", weekday: v.weekday, start: v.start, ...end };
  if (v.kind === "monthly" && int(v.dayOfMonth) && v.dayOfMonth >= 1 && v.dayOfMonth <= 31)
    return { kind: "monthly", dayOfMonth: v.dayOfMonth, start: v.start, ...end };
  if (v.kind === "yearly" && int(v.month) && int(v.day) && v.month >= 1 && v.month <= 12 && v.day >= 1 && v.day <= 31)
    return { kind: "yearly", month: v.month, day: v.day, start: v.start, ...end };
  return null;
}

function entry(v: unknown): IncomeEntry | null {
  if (!isObj(v) || !str(v.id) || !day(v.date)) return null;
  const amount = moneyOf(v.amount);
  if (!amount) return null;
  return {
    id: v.id,
    sourceId: str(v.sourceId) ? v.sourceId : null,
    ...(str(v.label) ? { label: v.label } : {}),
    date: v.date,
    amount,
  };
}

function snapshot(v: unknown): Snapshot | null {
  const balance = isObj(v) ? moneyOf(v.balance) : null;
  return isObj(v) && day(v.date) && balance ? { date: v.date, balance } : null;
}

const ACCOUNT_TYPES = ["cash", "bank", "card", "savings"] as const;
function account(v: unknown): Account | null {
  if (!isObj(v) || !str(v.id) || !str(v.name) || !day(v.balanceDate) || !str(v.icon, 40) || !hue(v.hue)) return null;
  const balance = moneyOf(v.balance);
  if (!balance || !ACCOUNT_TYPES.includes(v.type as Account["type"])) return null;
  return {
    id: v.id,
    name: v.name,
    type: v.type as Account["type"],
    balance,
    balanceDate: v.balanceDate,
    icon: v.icon,
    hue: v.hue,
    history: list(v.history, snapshot).filter((s) => s.balance.currency === balance.currency),
  };
}

const KINDS = ["income", "expense", "subscription", "debt"] as const;
const CATS = ["home", "bills", "groceries", "other"] as const;
function flow(v: unknown): Flow | null {
  if (!isObj(v) || !str(v.id) || !str(v.label) || !str(v.icon, 40) || !hue(v.hue) || !KINDS.includes(v.kind as Flow["kind"])) return null;
  const amount = moneyOf(v.amount);
  const rule = recurrence(v.recurrence);
  if (!amount || amount.minor < 0 || !rule) return null;
  const paid = list(v.paid, (p) => (isObj(p) && day(p.date) && day(p.on) ? { date: p.date, on: p.on } : null));
  const overdue = Array.isArray(v.overdue) ? v.overdue.filter(day) : [];
  return {
    id: v.id,
    kind: v.kind as Flow["kind"],
    label: v.label,
    amount,
    recurrence: rule,
    icon: v.icon,
    hue: v.hue,
    ...(v.budget === true ? { budget: true } : {}),
    ...(overdue.length ? { overdue } : {}),
    ...(CATS.includes(v.category as (typeof CATS)[number]) ? { category: v.category as Flow["category"] } : {}),
    ...(str(v.cancelUrl, 500) ? { cancelUrl: v.cancelUrl } : {}),
    ...(v.paused === true ? { paused: true } : {}),
    ...(paid.length ? { paid } : {}),
    ...(str(v.debtId) ? { debtId: v.debtId } : {}),
  };
}

function debt(v: unknown): Debt | null {
  if (!isObj(v) || !str(v.id) || !str(v.label) || !str(v.icon, 40) || !hue(v.hue)) return null;
  const originalPrincipal = moneyOf(v.originalPrincipal);
  const currentBalance = moneyOf(v.currentBalance);
  const minPayment = moneyOf(v.minPayment);
  if (
    !originalPrincipal ||
    !currentBalance ||
    !minPayment ||
    !int(v.rateBp) ||
    v.rateBp < 0 ||
    !int(v.dueDay) ||
    v.dueDay < 1 ||
    v.dueDay > 31
  )
    return null;
  return {
    id: v.id,
    label: v.label,
    originalPrincipal,
    currentBalance,
    rateBp: v.rateBp,
    minPayment,
    dueDay: v.dueDay,
    icon: v.icon,
    hue: v.hue,
  };
}

/** Unlock days keyed by trophy code, plus the optional savings goal and review day. Older saves had none: start empty. */
function trophies(v: unknown): Trophies {
  const out: Trophies = { unlocked: {} };
  if (!isObj(v)) return out;
  if (isObj(v.unlocked)) {
    for (const [code, when] of Object.entries(v.unlocked).slice(0, 50)) {
      if (/^[a-zA-Z0-9]{1,40}$/.test(code) && day(when)) out.unlocked[code] = when;
    }
  }
  if (isObj(v.goal) && int(v.goal.minor) && v.goal.minor > 0 && currency(v.goal.currency)) {
    out.goal = { minor: v.goal.minor, currency: v.goal.currency };
  }
  if (day(v.reviewedAt)) out.reviewedAt = v.reviewedAt;
  return out;
}
