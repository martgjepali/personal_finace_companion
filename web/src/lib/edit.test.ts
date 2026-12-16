import { describe, expect, it } from "vitest";
import { demoLedger } from "./demo-ledger";
import {
  addCheckIn,
  addImported,
  deleteCheckIn,
  deleteDebt,
  deleteEntry,
  deleteFlow,
  dueDateOf,
  editCheckIn,
  markPaid,
  markUnpaid,
  ruleFor,
  saveDebt,
  saveEntry,
  saveFlow,
  setPaused,
  setRate,
} from "./edit";
import { monthItems } from "./expenses";
import { upcoming, type Flow } from "./ledger";
import { money } from "./money";
import { deserialize, emptyLedger, serialize } from "./store";

const TODAY = new Date(2026, 11, 16);
const demo = () => demoLedger(TODAY);

describe("schedule form", () => {
  it("builds rules from one date", () => {
    expect(ruleFor("monthly", "2026-12-28")).toEqual({ kind: "monthly", dayOfMonth: 28, start: "2026-12-28" });
    expect(ruleFor("weekly", "2026-12-19")).toMatchObject({ kind: "weekly", weekday: 6 });
    expect(ruleFor("yearly", "2027-03-05")).toMatchObject({ kind: "yearly", month: 3, day: 5 });
    expect(ruleFor("once", "2026-12-20")).toEqual({ kind: "once", date: "2026-12-20" });
  });
  it("keeps an earlier start so history stays", () => {
    expect(ruleFor("monthly", "2026-12-28", "2026-10-01")).toMatchObject({ start: "2026-10-01" });
    expect(ruleFor("monthly", "2026-12-28", "2027-01-01")).toMatchObject({ start: "2026-12-28" });
  });
  it("shows the next due date", () => {
    expect(dueDateOf({ kind: "monthly", dayOfMonth: 10, start: "2026-01-10" }, "2026-12-16")).toBe("2027-01-10");
    expect(dueDateOf({ kind: "monthly", dayOfMonth: 10, start: "2026-01-10", end: "2026-06-30" }, "2026-12-16")).toBe("2026-06-10");
  });
});

describe("flows", () => {
  it("adds, edits and deletes", () => {
    const f: Flow = {
      id: "x",
      kind: "expense",
      label: "Phone",
      amount: money(150_000, "ALL"),
      recurrence: ruleFor("monthly", "2026-12-20"),
      icon: "smartphone",
      hue: "sky",
    };
    let l = saveFlow(demo(), f);
    expect(l.flows.at(-1)?.label).toBe("Phone");
    l = saveFlow(l, { ...f, label: "Mobile" });
    expect(l.flows.filter((x) => x.id === "x").map((x) => x.label)).toEqual(["Mobile"]);
    l = deleteFlow(l, "x");
    expect(l.flows.some((x) => x.id === "x")).toBe(false);
  });
  it("keeps logged payments when an income source is deleted", () => {
    const l = deleteFlow(demo(), "salary");
    const old = l.received.filter((r) => r.id.startsWith("rcv-sal"));
    expect(old.length).toBeGreaterThan(0);
    expect(old.every((r) => r.sourceId === null && r.label === "demo.flow.salary")).toBe(true);
  });
  it("pauses and resumes a subscription", () => {
    let l = setPaused(demo(), "music", true);
    const music = () => l.flows.find((f) => f.id === "music")!;
    expect(music().paused).toBe(true);
    expect(music().recurrence).toMatchObject({ end: "2026-12-15" });
    l = setPaused(l, "music", false);
    expect(music().paused).toBeUndefined();
    expect(music().recurrence).not.toHaveProperty("end");
  });
});

describe("paying bills", () => {
  it("marks an overdue bill paid and back", () => {
    let l = markPaid(demo(), "insurance", "2026-12-13");
    expect(l.flows.find((f) => f.id === "insurance")?.overdue).toEqual([]);
    expect(monthItems(l, "2026-12").find((i) => i.flow.id === "insurance")?.status).toBe("paid");
    l = markUnpaid(l, "insurance", "2026-12-13");
    expect(monthItems(l, "2026-12").find((i) => i.flow.id === "insurance")?.status).toBe("overdue");
  });
  it("takes a bill paid early off the upcoming list", () => {
    const l = markPaid(demo(), "power", "2026-12-18");
    expect(upcoming(l, 30, "ALL").some((o) => o.key === "power:2026-12-18")).toBe(false);
    expect(monthItems(l, "2026-12").find((i) => i.key === "power:2026-12-18")?.status).toBe("paid");
  });
});

describe("received", () => {
  it("adds sorted, edits and deletes", () => {
    let l = saveEntry(demo(), { id: "n", sourceId: null, label: "Gift", date: "2026-12-15", amount: money(500_000, "ALL") });
    expect(l.received[0].id).toBe("n");
    l = saveEntry(l, { ...l.received[0], date: "2026-01-01" });
    expect(l.received.at(-1)?.id).toBe("n");
    l = deleteEntry(l, "n");
    expect(l.received.some((r) => r.id === "n")).toBe(false);
  });
});

describe("check-ins", () => {
  const cur = (l: ReturnType<typeof demo>) => l.accounts.find((a) => a.id === "acc-current")!;
  it("adds a back-dated check-in into history", () => {
    const l = addCheckIn(demo(), "acc-current", money(1_000_000, "ALL"), "2026-12-01");
    expect(cur(l).balanceDate).toBe("2026-12-14");
    expect(cur(l).history.map((s) => s.date)).toContain("2026-12-01");
  });
  it("edits and deletes, promoting the next one when the latest goes", () => {
    let l = editCheckIn(demo(), "acc-current", "2026-12-14", money(5_000_000, "ALL"));
    expect(cur(l).balance.minor).toBe(5_000_000);
    l = deleteCheckIn(l, "acc-current", "2026-12-14");
    expect(cur(l).balanceDate).toBe("2026-12-07");
    expect(cur(l).history).toHaveLength(2);
  });
  it("never removes the last check-in", () => {
    let l = demo();
    const wallet = () => l.accounts.find((a) => a.id === "acc-wallet")!;
    l = deleteCheckIn(l, "acc-wallet", wallet().history[0].date);
    l = deleteCheckIn(l, "acc-wallet", wallet().balanceDate);
    expect(wallet().history).toHaveLength(0);
    expect(wallet().balance.minor).toBe(950_000);
  });
});

describe("debts", () => {
  it("keeps the repayment in step with the debt", () => {
    const d = demo().debts[0];
    let l = saveDebt(demo(), { ...d, minPayment: money(2_000_000, "ALL"), dueDay: 3 });
    const pay = l.flows.filter((f) => f.debtId === d.id);
    expect(pay).toHaveLength(1);
    expect(pay[0]).toMatchObject({ amount: { minor: 2_000_000 }, recurrence: { kind: "monthly", dayOfMonth: 3 } });
    l = deleteDebt(l, d.id);
    expect(l.debts.some((x) => x.id === d.id) || l.flows.some((f) => f.debtId === d.id)).toBe(false);
  });
  it("creates a repayment for a new debt and drops it once paid off", () => {
    const debt = {
      id: "new",
      label: "Laptop",
      originalPrincipal: money(100, "EUR"),
      currentBalance: money(100, "EUR"),
      rateBp: 0,
      minPayment: money(10, "EUR"),
      dueDay: 10,
      icon: "credit-card",
      hue: "sky" as const,
    };
    let l = saveDebt(emptyLedger("2026-12-16"), debt);
    expect(l.flows[0]).toMatchObject({ kind: "debt", recurrence: { start: "2027-01-10" } });
    l = saveDebt(l, { ...debt, currentBalance: money(0, "EUR") });
    expect(l.flows).toHaveLength(0);
  });
});

describe("rate and import", () => {
  it("puts the newest rate first", () => {
    const l = setRate(demo(), 99_000_000, "2026-12-16");
    expect(l.rates[0]).toMatchObject({ rateMicros: 99_000_000, effectiveDate: "2026-12-16" });
  });
  it("turns imported rows into income and paid expenses", () => {
    let n = 0;
    const l = addImported(
      emptyLedger("2026-12-16"),
      [
        { date: "2026-12-01", description: "Refund", amount: money(2_000, "EUR") },
        { date: "2026-12-02", description: "Coffee", amount: money(-30_000, "ALL") },
      ],
      () => `i${n++}`,
    );
    expect(l.received).toHaveLength(1);
    expect(l.flows[0]).toMatchObject({ label: "Coffee", amount: { minor: 30_000 }, paid: [{ date: "2026-12-02" }] });
  });
});

describe("store", () => {
  it("round-trips without the day", () => {
    const l = demo();
    const back = deserialize(serialize(l, "own"), "2027-01-01");
    expect(back?.source).toBe("own");
    expect(back?.ledger.today).toBe("2027-01-01");
    expect(back?.ledger.flows).toEqual(l.flows);
    expect(back?.ledger.accounts).toEqual(l.accounts);
    expect(back?.ledger.debts).toEqual(l.debts);
    expect(back?.ledger.received).toEqual(l.received);
  });
  it("rejects junk and drops malformed items", () => {
    expect(deserialize("nope", "2026-12-16")).toBeNull();
    expect(deserialize(JSON.stringify({ version: 99, data: {} }), "2026-12-16")).toBeNull();
    const raw = JSON.stringify({
      version: 1,
      source: "own",
      data: {
        flows: [
          {
            id: "ok",
            kind: "expense",
            label: "A",
            amount: { minor: 100, currency: "ALL" },
            recurrence: { kind: "once", date: "2026-12-01" },
            icon: "home",
            hue: "sky",
          },
          {
            id: "bad",
            kind: "expense",
            label: "B",
            amount: { minor: 1.5, currency: "ALL" },
            recurrence: { kind: "once", date: "2026-12-01" },
            icon: "home",
            hue: "sky",
          },
          { id: "bad2", kind: "hack", label: "C" },
        ],
        rates: [],
      },
    });
    const back = deserialize(raw, "2026-12-16")!;
    expect(back.ledger.flows.map((f) => f.id)).toEqual(["ok"]);
    expect(back.ledger.rates).toHaveLength(1);
  });
});
