import { describe, expect, it } from "vitest";
import { checkIns, recordCheckIn, staleAccounts, type Account, type Ledger } from "./ledger";
import { money, parseAmount } from "./money";

const acc = (over: Partial<Account> = {}): Account => ({
  id: "a", name: "A", type: "bank", balance: money(10_000, "ALL"), balanceDate: "2026-12-10",
  icon: "landmark", hue: "sky", history: [{ date: "2026-12-01", balance: money(12_500, "ALL") }], ...over,
});
const ledger = (accounts: Account[]): Ledger =>
  ({ today: "2026-12-15", rates: [], received: [], accounts, debts: [], flows: [], trophies: { unlocked: {} } }) as Ledger;

describe("checkIns", () => {
  it("lists every snapshot newest first with the change since the one before", () => {
    const list = checkIns(ledger([acc(), acc({ id: "b", balanceDate: "2026-12-12", history: [] })]));
    expect(list.map((c) => `${c.account.id}@${c.date}`)).toEqual(["b@2026-12-12", "a@2026-12-10", "a@2026-12-01"]);
    expect(list[1].change).toEqual(money(-2_500, "ALL"));
    expect(list[1].previousDate).toBe("2026-12-01");
    expect(list[0].change).toBeNull();
  });
});

describe("recordCheckIn", () => {
  it("moves the old balance into history", () => {
    const a = recordCheckIn(acc(), money(9_000, "ALL"), "2026-12-15");
    expect(a.balance.minor).toBe(9_000);
    expect(a.balanceDate).toBe("2026-12-15");
    expect(a.history[0]).toEqual({ date: "2026-12-10", balance: money(10_000, "ALL") });
  });
  it("replaces a check-in made earlier the same day", () => {
    const a = recordCheckIn(acc({ balanceDate: "2026-12-15" }), money(9_000, "ALL"), "2026-12-15");
    expect(a.history).toHaveLength(1);
  });
  it("clears the stale prompt", () => {
    const old = acc({ balanceDate: "2026-11-20" });
    expect(staleAccounts(ledger([old]))).toHaveLength(1);
    expect(staleAccounts(ledger([recordCheckIn(old, old.balance, "2026-12-15")]))).toHaveLength(0);
  });
  it("refuses a different currency", () => {
    expect(() => recordCheckIn(acc(), money(1, "EUR"), "2026-12-15")).toThrow();
  });
});

describe("parseAmount", () => {
  const all = (t: string) => parseAmount(t, "ALL")?.minor ?? null;
  it.each([
    ["9500", 950_000],
    ["9,500", 950_000],
    ["9.500", 950_000],
    ["9 500", 950_000],
    ["1,234,567", 123_456_700],
    ["1,234.50", 123_450],
    ["1.234,50", 123_450],
    ["12,5", 1_250],
    ["0.99", 99],
    ["−200", -20_000],
    ["-1 240,00 €", -124_000],
    ["9 500 L", 950_000],
  ])("%s", (text, minor) => expect(all(text)).toBe(minor));
  it.each(["", "abc", "1,23,4", "1..2", "--5", "12.345.6"])("rejects %j", (text) => expect(all(text)).toBeNull());
});

describe("income", () => {
  const base = (over: Partial<Ledger> = {}): Ledger =>
    ({
      today: "2026-12-15",
      rates: [{ base: "EUR", quote: "ALL", rateMicros: 100_000_000, effectiveDate: "2026-12-01" }],
      accounts: [], debts: [], trophies: { unlocked: {} },
      flows: [
        { id: "salary", kind: "income", label: "S", amount: money(100_000, "ALL"), recurrence: { kind: "monthly", dayOfMonth: 28, start: "2026-01-01" }, icon: "briefcase", hue: "lime" },
        { id: "gig", kind: "income", label: "G", amount: money(5_000, "EUR"), recurrence: { kind: "monthly", dayOfMonth: 10, start: "2026-01-01" }, icon: "pen-tool", hue: "mint" },
      ],
      received: [
        { id: "1", sourceId: "gig", date: "2026-12-10", amount: money(5_000, "EUR") },
        { id: "2", sourceId: "salary", date: "2026-11-28", amount: money(100_000, "ALL") },
        { id: "3", sourceId: null, date: "2026-11-03", amount: money(1_000, "ALL") },
      ],
      ...over,
    }) as Ledger;

  it("totals received income per month in one currency", async () => {
    const { incomeByMonth } = await import("./ledger");
    expect(incomeByMonth(base(), ["2026-11", "2026-12"], "ALL").map((m) => m.minor)).toEqual([101_000, 500_000]);
  });

  it("expects only sources not yet logged this month, from today on", async () => {
    const { expectedThisMonth } = await import("./ledger");
    expect(expectedThisMonth(base()).map((e) => `${e.flow.id}@${e.date}`)).toEqual(["salary@2026-12-28"]);
    expect(expectedThisMonth(base({ today: "2026-12-29" }))).toEqual([]);
  });

  it("logs a payment and clears it from expected", async () => {
    const { expectedThisMonth, logIncome } = await import("./ledger");
    const l = logIncome(base(), { id: "4", sourceId: "salary", date: "2026-12-15", amount: money(100_000, "ALL") });
    expect(l.received[0].id).toBe("4");
    expect(expectedThisMonth(l)).toEqual([]);
  });
});

describe("money now and this month", () => {
  const wallet = (over: Partial<Ledger> = {}): Ledger =>
    ({
      today: "2026-12-15",
      rates: [{ base: "EUR", quote: "ALL", rateMicros: 100_000_000, effectiveDate: "2026-12-01" }],
      accounts: [acc({ balance: money(1_000_000, "ALL"), balanceDate: "2026-12-10" })],
      debts: [],
      trophies: { unlocked: {} },
      flows: [
        { id: "salary", kind: "income", label: "S", amount: money(500_000, "ALL"), recurrence: { kind: "monthly", dayOfMonth: 20, start: "2026-01-01" }, icon: "briefcase", hue: "lime" },
        // Rent: paid on the 12th (after the count on the 10th) and on the 1st (before it).
        { id: "rent", kind: "expense", label: "R", amount: money(300_000, "ALL"), recurrence: { kind: "monthly", dayOfMonth: 1, start: "2026-01-01" }, icon: "home", hue: "sky", paid: [{ date: "2026-12-01", on: "2026-12-01" }, { date: "2026-12-12", on: "2026-12-12" }] },
        { id: "phone", kind: "expense", label: "P", amount: money(20_000, "ALL"), recurrence: { kind: "monthly", dayOfMonth: 25, start: "2026-01-01" }, icon: "phone", hue: "sky" },
      ],
      received: [{ id: "1", sourceId: null, date: "2026-12-14", amount: money(1_000, "EUR") }],
      ...over,
    }) as Ledger;

  it("adds income received and takes off bills paid since the last count", async () => {
    const { settle, totalCash } = await import("./ledger");
    // 1,000,000 + 100,000 (1,000 EUR) − 300,000 (paid on the 12th; the 1st was before the count)
    expect(totalCash(settle(wallet()), "ALL").minor).toBe(800_000);
    expect(settle(wallet({ accounts: [] })).accounts).toEqual([]);
  });

  it("sums the month so far, what is still to come, and the month-end balance", async () => {
    const { monthSummary, settle } = await import("./ledger");
    const m = monthSummary(settle(wallet()), "ALL");
    expect(m.cameIn.minor).toBe(100_000);
    expect(m.wentOut.minor).toBe(600_000);
    expect(m.stillIn.minor).toBe(500_000);
    expect(m.stillOut.minor).toBe(20_000);
    expect(m.endBalance.minor).toBe(800_000 + 500_000 - 20_000);
    expect(m.monthEnd).toBe("2026-12-31");
  });

  it("doesn't count pay twice when it was logged a few days early", async () => {
    const { upcoming } = await import("./ledger");
    const early = wallet({ received: [{ id: "2", sourceId: "salary", date: "2026-12-15", amount: money(500_000, "ALL") }] });
    expect(upcoming(early, 40, "ALL").filter((o) => o.flow.id === "salary").map((o) => o.date)).toEqual(["2027-01-20"]);
    // Logged long before: still expected.
    const old = wallet({ received: [{ id: "3", sourceId: "salary", date: "2026-12-01", amount: money(500_000, "ALL") }] });
    expect(upcoming(old, 10, "ALL").filter((o) => o.flow.id === "salary")).toHaveLength(1);
  });
});
