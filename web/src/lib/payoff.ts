// Debt payoff simulation, month by month, in integer minor units.
//
// Each month: interest accrues on every open balance, every open debt gets its
// minimum, and whatever is left of the monthly budget (all minimums plus the
// chosen extra) goes to one target debt. When a debt is cleared its minimum
// rolls into the budget for the rest, which is what makes both methods work.

export type Strategy = "snowball" | "avalanche";

export interface PayoffDebt {
  id: string;
  balance: number; // minor units, >= 0
  rateBp: number; // yearly interest in basis points (690 = 6.90%)
  minPayment: number; // minor units per month
}

export interface PayoffResult {
  /** Months until every balance is zero; null when the plan never gets there. */
  months: number | null;
  totalInterest: number;
  perDebt: Record<string, { months: number | null; interest: number }>;
  /** Balance per debt at the end of each month; index 0 is today. */
  series: Record<string, number>[];
}

const MAX_MONTHS = 600;

function pickTarget(open: PayoffDebt[], balances: Map<string, number>, strategy: Strategy) {
  return [...open].sort((a, b) => {
    const ba = balances.get(a.id)!;
    const bb = balances.get(b.id)!;
    if (strategy === "avalanche" && a.rateBp !== b.rateBp) return b.rateBp - a.rateBp;
    return ba - bb || a.id.localeCompare(b.id);
  })[0];
}

export function simulatePayoff(debts: PayoffDebt[], extra: number, strategy: Strategy): PayoffResult {
  if (!Number.isInteger(extra) || extra < 0) throw new Error("extra must be a non-negative integer");
  const balances = new Map(debts.map((d) => [d.id, Math.max(0, d.balance)]));
  const perDebt: PayoffResult["perDebt"] = Object.fromEntries(
    debts.map((d) => [d.id, { months: d.balance <= 0 ? 0 : null, interest: 0 }]),
  );
  const series: Record<string, number>[] = [Object.fromEntries(balances)];
  const budget = debts.reduce((a, d) => a + d.minPayment, 0) + extra;
  let totalInterest = 0;
  let stalled = 0;

  for (let month = 1; month <= MAX_MONTHS; month++) {
    const open = debts.filter((d) => balances.get(d.id)! > 0);
    if (open.length === 0) return { months: month - 1, totalInterest, perDebt, series };
    const before = open.reduce((a, d) => a + balances.get(d.id)!, 0);

    for (const d of open) {
      const interest = Math.round((balances.get(d.id)! * d.rateBp) / 10_000 / 12);
      balances.set(d.id, balances.get(d.id)! + interest);
      perDebt[d.id].interest += interest;
      totalInterest += interest;
    }

    let left = budget;
    for (const d of open) {
      const pay = Math.min(d.minPayment, balances.get(d.id)!, left);
      balances.set(d.id, balances.get(d.id)! - pay);
      left -= pay;
    }
    while (left > 0) {
      const still = open.filter((d) => balances.get(d.id)! > 0);
      if (still.length === 0) break;
      const target = pickTarget(still, balances, strategy);
      const pay = Math.min(left, balances.get(target.id)!);
      balances.set(target.id, balances.get(target.id)! - pay);
      left -= pay;
    }

    for (const d of open) {
      if (balances.get(d.id) === 0 && perDebt[d.id].months === null) perDebt[d.id].months = month;
    }
    series.push(Object.fromEntries(balances));

    const after = [...balances.values()].reduce((a, b) => a + b, 0);
    if (after === 0) return { months: month, totalInterest, perDebt, series };
    stalled = after >= before ? stalled + 1 : 0;
    if (stalled >= 12) break; // payments do not cover interest
  }
  return { months: null, totalInterest, perDebt, series };
}

/** "2026-12" plus n months. */
export function addMonths(yyyyMm: string, n: number): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}
