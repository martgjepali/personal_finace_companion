import { describe, expect, it } from "vitest";
import { demoLedger } from "../demo-ledger";
import { emptyLedger } from "../store";
import { forecast, settle, totalCash } from "../ledger";
import { money } from "../money";
import { answer, DEFAULT_CONFIG, detect, findAmount, greet, normalize, type Line } from "./rules";

const ledger = demoLedger(new Date(2026, 11, 16));
const find = (lines: Line[], key: string) => lines.find((l) => l.key === key);

describe("understanding questions", () => {
  it.each([
    ["How much money do I have?", "balance"],
    ["Sa para kam?", "balance"],
    ["Can I afford a 30,000 L phone this month?", "afford"],
    ["A e përballoj një telefon 30 000 lekë?", "afford"],
    ["How much did I spend this month?", "month"],
    ["Sa shpenzova këtë muaj?", "month"],
    ["What bills are due this week?", "upcoming"],
    ["Cilat fatura kam këtë javë?", "upcoming"],
    ["Did I miss any payment?", "overdue"],
    ["When is my next salary?", "income"],
    ["Kur vjen rroga?", "income"],
    ["How much do my subscriptions cost?", "subscriptions"],
    ["How much debt do I have left?", "debts"],
    ["Which debt should I pay off first?", "payoff"],
    ["How will I end the month?", "monthEnd"],
    ["Will I go negative?", "lowest"],
    ["Where does my money go?", "categories"],
    ["How am I doing?", "status"],
    ["What can you do?", "help"],
    ["tell me a joke", "unknown"],
  ])("%s → %s", (q, intent) => {
    expect(detect(q).intent).toBe(intent);
  });

  it("drops accents so Albanian matches without ë or ç", () => {
    expect(normalize("Çfarë? Përballoj!")).toBe("cfare perballoj");
  });

  it("reads amounts in many shapes", () => {
    expect(findAmount("afford 30,000 l", "ALL")).toEqual(money(3_000_000, "ALL"));
    expect(findAmount("afford 30 000 leke", "EUR")).toEqual(money(3_000_000, "ALL"));
    expect(findAmount("afford 30k", "ALL")).toEqual(money(3_000_000, "ALL"));
    expect(findAmount("afford €200", "ALL")).toEqual(money(20_000, "EUR"));
    expect(findAmount("afford 199.50 eur", "ALL")).toEqual(money(19_950, "EUR"));
    expect(findAmount("afford a phone", "ALL")).toBeNull();
  });

  it("checks the owner's own rules first", () => {
    const rules = [{ keywords: ["vacation", "pushime"], reply: "Save 10,000 L a month for it." }];
    expect(detect("How much for my vacation budget?", rules).intent).toBe("custom");
    const r = answer("pushimet?", ledger, "ALL", { ...DEFAULT_CONFIG, rules });
    expect(r.lines[0]).toEqual({ key: "custom", values: { text: "Save 10,000 L a month for it." } });
  });
});

describe("answers use the real figures", () => {
  it("balance is the settled cash total", () => {
    const r = answer("how much money do I have", ledger, "ALL");
    expect(r.lines[0].values?.amount).toEqual({ money: totalCash(settle(ledger), "ALL") });
    expect(r.lines[0].items).toHaveLength(ledger.accounts.length);
  });

  it("afford compares the price with the lowest point ahead", () => {
    const low = forecast(settle(ledger), 30, "ALL").lowest.balance.minor;
    // Prices are typed in lek; balances are kept in qindarka (1/100).
    const yes = answer(`can I afford ${Math.floor(low / 200)}`, ledger, "ALL");
    expect(yes.lines[0].key).toBe("affordYes");
    const price = Math.ceil(low / 100) + 10;
    const no = answer(`can I afford ${price}`, ledger, "ALL");
    expect(no.lines[0].key).toBe("affordNo");
    expect(no.lines[0].values?.short).toEqual({ money: money(price * 100 - low, "ALL") });
  });

  it("a cushion turns a yes into a careful yes", () => {
    const low = forecast(settle(ledger), 30, "ALL").lowest.balance.minor;
    const r = answer(`can I afford ${Math.floor(low / 200)}`, ledger, "ALL", {
      ...DEFAULT_CONFIG,
      cushion: low / 100,
      cushionCurrency: "ALL",
    });
    expect(r.lines[0].key).toBe("affordTight");
  });

  it("asks for a price when there is none", () => {
    expect(answer("can I afford it?", ledger, "ALL").lines[0].key).toBe("affordHow");
  });

  it("greets with a check of everything", () => {
    const r = greet(ledger, "ALL", { ...DEFAULT_CONFIG, name: "Penny" });
    expect(r.lines[0]).toEqual({ key: "hello", values: { name: "Penny" } });
    expect(find(r.lines, "cashNow")).toBeTruthy();
  });

  it("says so when the wallet is empty", () => {
    expect(answer("how much money do I have", emptyLedger("2026-12-16"), "ALL").lines[0].key).toBe("emptyWallet");
  });

  it("every built-in question has an answer", () => {
    for (const q of [
      "status",
      "balance",
      "afford 1000",
      "spent this month",
      "bills due",
      "overdue",
      "salary",
      "subscriptions",
      "debt",
      "which debt first",
      "end of month",
      "lowest",
      "categories",
      "help",
    ]) {
      const r = answer(q, ledger, "EUR");
      expect(r.lines.length, q).toBeGreaterThan(0);
    }
  });
});
