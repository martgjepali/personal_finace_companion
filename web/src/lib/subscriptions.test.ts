import { describe, expect, it } from "vitest";
import type { Flow } from "./ledger";
import { money } from "./money";
import { monthlyCost, renewal, safeCancelUrl, yearlyCost } from "./subscriptions";

const rates = { rates: [{ base: "EUR" as const, quote: "ALL" as const, rateMicros: 100_000_000, effectiveDate: "2026-01-01" }] };
const sub = (over: Partial<Flow>): Flow => ({
  id: "s", kind: "subscription", label: "S", amount: money(1_099, "EUR"),
  recurrence: { kind: "monthly", dayOfMonth: 12, start: "2026-01-01" }, icon: "music", hue: "peri", ...over,
});

describe("subscription costs", () => {
  it("annualises monthly, yearly and weekly cycles", () => {
    expect(yearlyCost(sub({}), "EUR", rates).minor).toBe(13_188);
    expect(monthlyCost(sub({}), "EUR", rates).minor).toBe(1_099);
    const yearly = sub({ amount: money(3_999, "EUR"), recurrence: { kind: "yearly", month: 3, day: 1, start: "2026-01-01" } });
    expect(yearlyCost(yearly, "EUR", rates).minor).toBe(3_999);
    expect(monthlyCost(yearly, "EUR", rates).minor).toBe(333); // 3999 / 12 = 333.25
    const weekly = sub({ amount: money(500, "ALL"), recurrence: { kind: "weekly", weekday: 1, start: "2026-01-01" } });
    expect(yearlyCost(weekly, "ALL", rates).minor).toBe(26_000);
  });

  it("converts into the display currency", () => {
    expect(monthlyCost(sub({}), "ALL", rates).minor).toBe(109_900); // €10.99 at 100 = 1,099.00 L
  });
});

describe("renewal", () => {
  it("counts days to the next renewal and how much of the cycle has gone", () => {
    expect(renewal(sub({}), "2026-12-07")).toEqual({ next: "2026-12-12", days: 5, elapsed: 25 / 30 });
  });

  it("renews today when today is the billing day", () => {
    expect(renewal(sub({}), "2026-12-12")?.days).toBe(0);
  });

  it("returns null once a subscription has ended", () => {
    expect(renewal(sub({ recurrence: { kind: "monthly", dayOfMonth: 5, start: "2026-01-01", end: "2026-11-20" } }), "2026-12-15")).toBeNull();
  });
});

describe("safeCancelUrl", () => {
  it("keeps https links and drops anything else", () => {
    expect(safeCancelUrl("https://example.com/cancel")).toBe("https://example.com/cancel");
    expect(safeCancelUrl("javascript:alert(1)")).toBeNull();
    expect(safeCancelUrl("http://example.com")).toBeNull();
    expect(safeCancelUrl("not a url")).toBeNull();
    expect(safeCancelUrl(undefined)).toBeNull();
  });
});
