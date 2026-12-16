import { describe, expect, it } from "vitest";
import type { Account, Debt, Flow, Ledger } from "./ledger";
import { money } from "./money";
import { deserialize, emptyLedger, serialize } from "./store";
import { demoLedger } from "./demo-ledger";
import {
  awardTrophies,
  bestDebtReduction,
  markReviewed,
  newlyEarned,
  paidOnTime,
  progress,
  setGoal,
  TROPHIES,
  unlockedCount,
} from "./trophies";

const TODAY = "2026-12-16";
const base = (): Ledger => emptyLedger(TODAY);
const def = (code: string) => TROPHIES.find((d) => d.code === code)!;

const account = (over: Partial<Account> = {}): Account => ({
  id: "a1",
  name: "Bank",
  type: "bank",
  balance: money(100_00, "ALL"),
  balanceDate: TODAY,
  icon: "landmark",
  hue: "sky",
  history: [],
  ...over,
});
const debt = (original: number, current: number): Debt => ({
  id: "d1",
  label: "Loan",
  originalPrincipal: money(original, "ALL"),
  currentBalance: money(current, "ALL"),
  rateBp: 0,
  minPayment: money(1_000, "ALL"),
  dueDay: 5,
  icon: "landmark",
  hue: "sky",
});
const bill = (paid: { date: string; on: string }[]): Flow => ({
  id: "b1",
  kind: "expense",
  label: "Rent",
  amount: money(30_000_00, "ALL"),
  recurrence: { kind: "monthly", dayOfMonth: 1, start: "2025-01-01" },
  icon: "home",
  hue: "sky",
  paid,
});

describe("trophy catalogue", () => {
  it("has unique codes and only care-based criteria", () => {
    expect(new Set(TROPHIES.map((d) => d.code)).size).toBe(TROPHIES.length);
    for (const d of TROPHIES) expect(d.criteria).not.toMatch(/spend|streak/i);
  });
});

describe("progress and unlocking", () => {
  it("First Map unlocks with the first account", () => {
    expect(newlyEarned(base())).toEqual([]);
    const l = { ...base(), accounts: [account()] };
    expect(newlyEarned(l)).toContain("firstMap");
  });

  it("Income Logged counts received payments up to ten", () => {
    const entry = (i: number) => ({ id: `r${i}`, sourceId: null, label: "x", date: TODAY, amount: money(100, "ALL") });
    const nine = { ...base(), received: Array.from({ length: 9 }, (_, i) => entry(i)) };
    expect(progress(def("incomeLogged"), nine)).toMatchObject({ value: 9, target: 10 });
    const twelve = { ...base(), received: Array.from({ length: 12 }, (_, i) => entry(i)) };
    expect(progress(def("incomeLogged"), twelve).value).toBe(10);
    expect(newlyEarned(twelve)).toContain("incomeLogged");
  });

  it("On Time Hero only counts bills paid on or before the due date", () => {
    const paid = [
      ...Array.from({ length: 9 }, (_, i) => ({ date: `2026-0${(i % 9) + 1}-01`, on: `2026-0${(i % 9) + 1}-01` })),
      { date: "2026-10-01", on: "2026-10-04" }, // late: doesn't count
    ];
    const l = { ...base(), flows: [bill(paid)] };
    expect(paidOnTime(l)).toBe(9);
    expect(newlyEarned(l)).not.toContain("onTimeHero");
    const ten = { ...base(), flows: [bill([...paid, { date: "2026-11-01", on: "2026-10-30" }])] };
    expect(newlyEarned(ten)).toContain("onTimeHero");
  });

  it("Debt Slayer tiers follow the best paid-down share", () => {
    const l = { ...base(), debts: [debt(1_000_00, 480_00)] };
    expect(bestDebtReduction(l)).toBe(52);
    expect(newlyEarned(l)).toEqual(expect.arrayContaining(["debtSlayer25", "debtSlayer50"]));
    expect(newlyEarned(l)).not.toContain("debtSlayer100");
    expect(newlyEarned({ ...base(), debts: [debt(1_000_00, 0)] })).toContain("debtSlayer100");
    expect(progress(def("debtSlayer25"), base()).needs).toBe("debt");
  });

  it("Rainy Day needs a goal, then savings above it (other currencies converted)", () => {
    const savings = account({ id: "s", type: "savings", balance: money(1_000_00, "EUR") });
    const l = { ...base(), accounts: [savings] };
    expect(progress(def("rainyDay"), l).needs).toBe("goal");
    expect(newlyEarned(setGoal(l, money(1_000_00, "EUR")))).not.toContain("rainyDay"); // equal is not above
    expect(newlyEarned(setGoal(l, money(900_00, "EUR")))).toContain("rainyDay");
    // 1,000 EUR at 97.40 = 97,400 L
    expect(progress(def("rainyDay"), setGoal(l, money(100_000_00, "ALL")))).toMatchObject({ value: 97_400_00, target: 100_000_00 });
  });

  it("Clean Books wants every account checked in the last 30 days", () => {
    const old = account({ id: "a2", balanceDate: "2026-11-01" });
    const l = { ...base(), accounts: [account(), old] };
    expect(progress(def("cleanBooks"), l)).toMatchObject({ value: 1, target: 2 });
    expect(newlyEarned(l)).not.toContain("cleanBooks");
    expect(newlyEarned({ ...l, accounts: [account(), { ...old, balanceDate: "2026-11-20" }] })).toContain("cleanBooks");
  });

  it("Renewal Radar unlocks after a full review", () => {
    expect(newlyEarned(base())).not.toContain("renewalRadar");
    expect(newlyEarned(markReviewed(base()))).toContain("renewalRadar");
  });

  it("unlocked trophies keep their date even if the numbers fall back", () => {
    const { ledger, codes } = awardTrophies({ ...base(), accounts: [account()] });
    expect(codes).toContain("firstMap");
    expect(ledger.trophies.unlocked.firstMap).toBe(TODAY);
    const later = { ...ledger, today: "2027-01-10", accounts: [] };
    expect(awardTrophies(later).codes).toEqual([]);
    expect(unlockedCount(later)).toBeGreaterThanOrEqual(1);
    expect(awardTrophies(later).ledger).toBe(later); // nothing new: same object
  });
});

describe("saving trophies", () => {
  it("round-trips and drops junk", () => {
    const l = {
      ...setGoal(markReviewed(base()), money(500_00, "EUR")),
      trophies: { unlocked: { firstMap: TODAY }, goal: money(500_00, "EUR"), reviewedAt: TODAY },
    };
    expect(deserialize(serialize(l, "own"), TODAY)!.ledger.trophies).toEqual(l.trophies);
    const raw = JSON.stringify({
      version: 1,
      source: "own",
      data: { trophies: { unlocked: { firstMap: "nope", "bad code!": TODAY, cleanBooks: TODAY }, goal: { minor: 1.5, currency: "USD" } } },
    });
    expect(deserialize(raw, TODAY)!.ledger.trophies).toEqual({ unlocked: { cleanBooks: TODAY } });
  });

  it("older saves without trophies start empty", () => {
    const raw = JSON.stringify({ version: 1, source: "own", data: { achievements: { unlocked: 3, total: 7 } } });
    expect(deserialize(raw, TODAY)!.ledger.trophies).toEqual({ unlocked: {} });
  });

  it("the sample shows what it already earned, dated in the past", () => {
    const demo = demoLedger(new Date(2026, 11, 16));
    const codes = Object.keys(demo.trophies.unlocked);
    expect(codes).toEqual(expect.arrayContaining(["firstMap", "incomeLogged", "debtSlayer50", "cleanBooks"]));
    for (const d of Object.values(demo.trophies.unlocked)) expect(d < demo.today).toBe(true);
    expect(codes).not.toContain("rainyDay");
  });
});
