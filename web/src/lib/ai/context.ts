// What an AI assistant would be allowed to see: a minimized, pseudonymized summary.
// No names, account or creditor labels, notes, or ids; amounts rounded and grouped.
// Nothing calls an AI yet (see assistant.ts): this is the one door any future provider must use.
import type { Ledger } from "../ledger";
import { debtSummary, monthSummary, monthlySubscriptions, settle, totalCash } from "../ledger";
import type { Currency, Money } from "../money";
import { breakdown } from "../expenses";

/** Round to the nearest 1,000 (in major units) so exact amounts never leave the device. */
const ROUND_TO_MAJOR = 1_000;
export const rounded = (m: Money): number => Math.round(m.minor / 100 / ROUND_TO_MAJOR) * ROUND_TO_MAJOR;

export interface AiContext {
  currency: Currency;
  /** Year and month only (e.g. "2026-12"): no exact dates. */
  month: string;
  cashNow: number;
  accountCount: number;
  thisMonth: { cameIn: number; wentOut: number; stillIn: number; stillOut: number; endBalance: number };
  /** Planned spending this month, by category only. */
  spendingByCategory: { category: string; total: number }[];
  subscriptionsPerMonth: number;
  /** Debts as anonymous rows: balance, rate and minimum, no lender names. */
  debts: { balance: number; ratePct: number; minPayment: number }[];
  debtPaidPct: number;
}

export function aiContext(ledger: Ledger, currency: Currency): AiContext {
  const now = settle(ledger);
  const m = monthSummary(now, currency);
  const month = now.today.slice(0, 7);
  const debt = debtSummary(now, currency);
  return {
    currency,
    month,
    cashNow: rounded(totalCash(now, currency)),
    accountCount: now.accounts.length,
    thisMonth: {
      cameIn: rounded(m.cameIn),
      wentOut: rounded(m.wentOut),
      stillIn: rounded(m.stillIn),
      stillOut: rounded(m.stillOut),
      endBalance: rounded(m.endBalance),
    },
    spendingByCategory: breakdown(now, month, currency).map((s) => ({ category: s.category, total: rounded(s.total) })),
    subscriptionsPerMonth: rounded(monthlySubscriptions(now, currency)),
    debts: now.debts.map((d) => ({
      balance: rounded(d.currentBalance),
      ratePct: Math.round(d.rateBp / 10) / 10,
      minPayment: rounded(d.minPayment),
    })),
    debtPaidPct: debt.paidPct,
  };
}
