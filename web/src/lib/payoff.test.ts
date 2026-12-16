import { describe, expect, it } from "vitest";
import { addMonths, simulatePayoff, type PayoffDebt } from "./payoff";

const zeroRate: PayoffDebt = { id: "a", balance: 10_000, rateBp: 0, minPayment: 1_000 };

describe("simulatePayoff", () => {
  it("pays a zero-interest debt in balance / payment months", () => {
    const r = simulatePayoff([zeroRate], 0, "snowball");
    expect(r.months).toBe(10);
    expect(r.totalInterest).toBe(0);
    expect(r.series).toHaveLength(11);
    expect(r.series.at(-1)).toEqual({ a: 0 });
  });

  it("extra payments finish sooner", () => {
    expect(simulatePayoff([zeroRate], 1_000, "snowball").months).toBe(5);
  });

  it("charges monthly interest in whole minor units", () => {
    const r = simulatePayoff([{ id: "a", balance: 120_000, rateBp: 1200, minPayment: 50_000 }], 0, "snowball");
    // Month 1 interest: 120,000 × 12% / 12 = 1,200.
    expect(r.series[1].a).toBe(120_000 + 1_200 - 50_000);
    expect(Number.isInteger(r.totalInterest)).toBe(true);
    expect(r.months).toBe(3);
  });

  it("snowball targets the smallest balance, avalanche the highest rate", () => {
    const debts: PayoffDebt[] = [
      { id: "small", balance: 5_000, rateBp: 500, minPayment: 500 },
      { id: "costly", balance: 50_000, rateBp: 2400, minPayment: 1_000 },
    ];
    const snow = simulatePayoff(debts, 2_000, "snowball");
    const ava = simulatePayoff(debts, 2_000, "avalanche");
    expect(snow.perDebt.small.months!).toBeLessThan(ava.perDebt.small.months!);
    expect(ava.perDebt.costly.months!).toBeLessThan(snow.perDebt.costly.months!);
    expect(ava.totalInterest).toBeLessThanOrEqual(snow.totalInterest);
  });

  it("rolls a cleared debt's minimum into the next one", () => {
    const debts: PayoffDebt[] = [
      { id: "a", balance: 1_000, rateBp: 0, minPayment: 1_000 },
      { id: "b", balance: 10_000, rateBp: 0, minPayment: 1_000 },
    ];
    // Month 1 clears a; from month 2 b gets 2,000 a month: 9,000 left → 5 more months.
    expect(simulatePayoff(debts, 0, "snowball").perDebt.b.months).toBe(6);
  });

  it("reports never when payments do not cover interest", () => {
    const r = simulatePayoff([{ id: "a", balance: 1_000_000, rateBp: 2400, minPayment: 10_000 }], 0, "snowball");
    expect(r.months).toBeNull();
    expect(r.perDebt.a.months).toBeNull();
  });

  it("handles an already cleared debt and no debts", () => {
    expect(simulatePayoff([{ ...zeroRate, balance: 0 }], 0, "snowball").months).toBe(0);
    expect(simulatePayoff([], 0, "avalanche").months).toBe(0);
  });

  it("rejects fractional extra amounts", () => {
    expect(() => simulatePayoff([zeroRate], 10.5, "snowball")).toThrow();
  });
});

describe("addMonths", () => {
  it("rolls over years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", 23)).toBe("2027-12");
    expect(addMonths("2026-05", 0)).toBe("2026-05");
  });
});
