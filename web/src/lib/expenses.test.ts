import { describe, expect, it } from "vitest";
import { breakdown, monthItems } from "./expenses";
import type { Flow, Ledger } from "./ledger";
import { money } from "./money";

const flow = (over: Partial<Flow>): Flow => ({
  id: "x", kind: "expense", label: "X", amount: money(1_000, "ALL"),
  recurrence: { kind: "monthly", dayOfMonth: 1, start: "2026-01-01" }, icon: "home", hue: "peri", ...over,
});
const ledger = (flows: Flow[]): Ledger =>
  ({
    today: "2026-12-15", flows, received: [], accounts: [], debts: [], achievements: { unlocked: 0, total: 0 },
    rates: [{ base: "EUR", quote: "ALL", rateMicros: 100_000_000, effectiveDate: "2026-12-01" }],
  }) as Ledger;

describe("monthItems", () => {
  const l = ledger([
    flow({ id: "rent", category: "home" }),
    flow({ id: "power", category: "bills", recurrence: { kind: "monthly", dayOfMonth: 18, start: "2026-01-01" } }),
    flow({ id: "late", category: "other", recurrence: { kind: "once", date: "2026-11-20" }, overdue: ["2026-11-20"] }),
    flow({ id: "food", category: "groceries", budget: true, recurrence: { kind: "weekly", weekday: 6, start: "2026-01-01" } }),
    flow({ id: "music", kind: "subscription" }),
  ]);

  it("marks past dates paid, future due, and carries earlier overdue bills in", () => {
    expect(monthItems(l, "2026-12").map((i) => `${i.flow.id}:${i.status}`)).toEqual(["late:overdue", "rent:paid", "power:due"]);
  });

  it("leaves out budgets and subscriptions", () => {
    expect(monthItems(l, "2026-12").some((i) => i.flow.id === "food" || i.flow.id === "music")).toBe(false);
  });

  it("honours bills marked paid", () => {
    const items = monthItems(l, "2026-12", new Set(["late:2026-11-20", "power:2026-12-18"]));
    expect(items.map((i) => i.status)).toEqual(["paid", "paid", "paid"]);
  });
});

describe("breakdown", () => {
  it("totals each category for the month in one currency, largest first", () => {
    const l = ledger([
      flow({ id: "rent", category: "home", amount: money(30_000, "ALL") }),
      flow({ id: "food", category: "groceries", budget: true, recurrence: { kind: "weekly", weekday: 6, start: "2026-01-01" } }),
      flow({ id: "music", kind: "subscription", amount: money(100, "EUR") }),
    ]);
    // December 2026 has four Saturdays (5, 12, 19, 26).
    expect(breakdown(l, "2026-12", "ALL").map((s) => `${s.category}=${s.total.minor}`)).toEqual([
      "home=30000", "subscriptions=10000", "groceries=4000",
    ]);
  });
});
