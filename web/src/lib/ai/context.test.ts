import { describe, expect, it } from "vitest";
import { demoLedger } from "../demo-ledger";
import type { Ledger } from "../ledger";
import { money } from "../money";
import { NullProvider, type AssistantProvider } from "./assistant";
import { aiContext, rounded } from "./context";

describe("aiContext", () => {
  const base = demoLedger(new Date(2026, 11, 16));
  // Give everything distinctive names, notes and amounts, then make sure none of it gets through.
  const marked: Ledger = {
    ...base,
    accounts: base.accounts.map((a, i) => ({
      ...a,
      name: `SECRET-ACCOUNT-${i}`,
      balance: money(a.balance.minor + 4_321, a.balance.currency),
    })),
    flows: base.flows.map((f, i) => ({
      ...f,
      id: `id-flow-${i}`,
      label: `SECRET-FLOW-${i}`,
      cancelUrl: f.cancelUrl ? "https://secret.example/x" : undefined,
    })),
    debts: base.debts.map((d, i) => ({ ...d, id: `id-debt-${i}`, label: `SECRET-LENDER-${i}` })),
    received: base.received.map((r, i) => ({ ...r, id: `id-rcv-${i}`, label: `SECRET-INCOME-${i}` })),
  };

  it("never includes names, labels, links or ids", () => {
    const text = JSON.stringify(aiContext(marked, "ALL"));
    expect(text).not.toMatch(/SECRET|secret\.example/);
    expect(text).not.toContain("id-");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/); // no exact dates
  });

  it("rounds every amount to the nearest 1,000", () => {
    const ctx = aiContext(marked, "ALL");
    const amounts = [
      ctx.cashNow,
      ...Object.values(ctx.thisMonth),
      ctx.subscriptionsPerMonth,
      ...ctx.spendingByCategory.map((s) => s.total),
      ...ctx.debts.flatMap((d) => [d.balance, d.minPayment]),
    ];
    for (const a of amounts) expect(Math.abs(a % 1_000)).toBe(0);
    expect(rounded(money(123_456_78, "ALL"))).toBe(123_000);
  });

  it("ships switched off", async () => {
    const p: AssistantProvider = new NullProvider();
    expect(await p.summarizeMonth(aiContext(base, "ALL"))).toEqual({ ok: false, reason: "notEnabled" });
    expect(await p.suggestBudget(aiContext(base, "ALL"))).toEqual({ ok: false, reason: "notEnabled" });
    expect(await p.explainDebtStrategy(aiContext(base, "ALL"))).toEqual({ ok: false, reason: "notEnabled" });
  });
});
