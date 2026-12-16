// Synthetic demo ledger, dated relative to today so the dashboard always has
// a live month to show. Shown until the person starts their own wallet.
import type { Ledger } from "./ledger";
import { money } from "./money";
import { addDays, toDay } from "./recurrence";
import { addMonths } from "./payoff";
import { newlyEarned } from "./trophies";

const L = (major: number) => money(Math.round(major * 100), "ALL");
const E = (major: number) => money(Math.round(major * 100), "EUR");

export function demoLedger(now = new Date()): Ledger {
  // Use the user's local calendar day, expressed as a UTC day string.
  const today = toDay(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
  const monthStart = today.slice(0, 8) + "01";
  const start = addDays(monthStart, -62);

  // Six months of payments that actually arrived (n months back, day of month).
  const month = today.slice(0, 7);
  const on = (n: number, day: number) => `${addMonths(month, -n)}-${String(day).padStart(2, "0")}`;
  const salaries = [108_000, 108_000, 110_000, 112_000, 112_000];
  const freelance: (number | null)[] = [300, null, 350, 280, 350];

  const ledger: Ledger = {
    today,
    received: [
      ...salaries.map((a, i) => ({ id: `rcv-sal-${i}`, sourceId: "salary", date: on(5 - i, 28), amount: L(a) })),
      ...freelance.flatMap((a, i) => (a === null ? [] : [{ id: `rcv-fr-${i}`, sourceId: "freelance", date: on(5 - i, 10), amount: E(a) }])),
      ...(Number(today.slice(8)) >= 10 ? [{ id: "rcv-fr-now", sourceId: "freelance", date: on(0, 10), amount: E(350) }] : []),
      { id: "rcv-bike", sourceId: null, label: "demo.flow.bike", date: addDays(today, -12), amount: L(8_000) },
    ].sort((a, b) => (a.date < b.date ? 1 : -1)),
    rates: [{ base: "EUR", quote: "ALL", rateMicros: 97_400_000, effectiveDate: addDays(today, -3) }],
    // Rainy Day: a savings goal the sample is part-way to.
    trophies: { unlocked: {}, goal: E(2_000) },
    accounts: [
      {
        id: "acc-current",
        name: "demo.acc.current",
        type: "bank",
        balance: L(142_800),
        balanceDate: addDays(today, -2),
        icon: "landmark",
        hue: "sky",
        history: [
          { date: addDays(today, -9), balance: L(139_600) },
          { date: addDays(today, -17), balance: L(146_100) },
          { date: addDays(today, -31), balance: L(151_200) },
        ],
      },
      {
        id: "acc-savings",
        name: "demo.acc.savings",
        type: "savings",
        balance: E(1_240),
        balanceDate: addDays(today, -5),
        icon: "piggy-bank",
        hue: "mint",
        history: [
          { date: addDays(today, -36), balance: E(1_200) },
          { date: addDays(today, -66), balance: E(1_150) },
        ],
      },
      {
        id: "acc-wallet",
        name: "demo.acc.wallet",
        type: "cash",
        balance: L(9_500),
        balanceDate: addDays(today, -16),
        icon: "wallet",
        hue: "apricot",
        history: [{ date: addDays(today, -30), balance: L(11_000) }],
      },
    ],
    debts: [
      {
        id: "debt-car",
        label: "demo.flow.carLoan",
        originalPrincipal: L(1_200_000),
        currentBalance: L(640_000),
        rateBp: 690,
        minPayment: L(18_500),
        dueDay: 15,
        icon: "car-front",
        hue: "sky",
      },
      {
        id: "debt-card",
        label: "demo.flow.creditCard",
        originalPrincipal: L(150_000),
        currentBalance: L(72_300),
        rateBp: 1990,
        minPayment: L(5_000),
        dueDay: 21,
        icon: "credit-card",
        hue: "coral",
      },
      {
        id: "debt-family",
        label: "demo.flow.familyLoan",
        originalPrincipal: L(60_000),
        currentBalance: L(40_000),
        rateBp: 0,
        minPayment: L(4_000),
        dueDay: 5,
        icon: "heart-handshake",
        hue: "peri",
      },
    ],
    flows: [
      {
        id: "salary",
        kind: "income",
        label: "demo.flow.salary",
        amount: L(112_000),
        recurrence: { kind: "monthly", dayOfMonth: 28, start },
        icon: "briefcase",
        hue: "lime",
      },
      {
        id: "freelance",
        kind: "income",
        label: "demo.flow.freelance",
        amount: E(350),
        recurrence: { kind: "monthly", dayOfMonth: 10, start },
        icon: "pen-tool",
        hue: "mint",
      },
      {
        id: "rent",
        kind: "expense",
        category: "home",
        label: "demo.flow.rent",
        amount: L(38_000),
        recurrence: { kind: "monthly", dayOfMonth: 1, start },
        icon: "home",
        hue: "peri",
      },
      {
        id: "power",
        kind: "expense",
        category: "bills",
        label: "demo.flow.electricity",
        amount: L(4_200),
        recurrence: { kind: "monthly", dayOfMonth: 18, start },
        icon: "zap",
        hue: "apricot",
      },
      {
        id: "water",
        kind: "expense",
        category: "bills",
        label: "demo.flow.water",
        amount: L(1_350),
        recurrence: { kind: "monthly", dayOfMonth: 20, start },
        icon: "droplets",
        hue: "sky",
      },
      {
        id: "internet",
        kind: "expense",
        category: "bills",
        label: "demo.flow.internet",
        amount: L(2_400),
        recurrence: { kind: "monthly", dayOfMonth: 22, start },
        icon: "wifi",
        hue: "sky",
      },
      {
        id: "groceries",
        kind: "expense",
        category: "groceries",
        label: "demo.flow.groceries",
        amount: L(6_500),
        recurrence: { kind: "weekly", weekday: 6, start },
        icon: "shopping-basket",
        hue: "mint",
        budget: true,
      },
      {
        id: "dentist",
        kind: "expense",
        category: "other",
        label: "demo.flow.dentist",
        amount: L(7_000),
        recurrence: { kind: "once", date: addDays(today, 9) },
        icon: "stethoscope",
        hue: "mint",
      },
      {
        id: "insurance",
        kind: "expense",
        category: "other",
        label: "demo.flow.carInsurance",
        amount: L(16_800),
        recurrence: { kind: "once", date: addDays(today, -3) },
        overdue: [addDays(today, -3)],
        icon: "car",
        hue: "coral",
      },
      {
        id: "music",
        kind: "subscription",
        cancelUrl: "https://example.com/account/music",
        label: "demo.flow.music",
        amount: E(10.99),
        recurrence: { kind: "monthly", dayOfMonth: 12, start },
        icon: "music",
        hue: "peri",
      },
      {
        id: "video",
        kind: "subscription",
        cancelUrl: "https://example.com/account/video",
        label: "demo.flow.video",
        amount: E(12.99),
        recurrence: { kind: "monthly", dayOfMonth: 3, start },
        icon: "tv",
        hue: "coral",
      },
      {
        id: "cloud",
        kind: "subscription",
        cancelUrl: "https://example.com/account/cloud",
        label: "demo.flow.cloud",
        amount: E(2.99),
        recurrence: { kind: "monthly", dayOfMonth: 26, start },
        icon: "cloud",
        hue: "sky",
      },
      {
        id: "gym",
        kind: "subscription",
        cancelUrl: "https://example.com/account/gym",
        label: "demo.flow.gym",
        amount: L(3_500),
        recurrence: { kind: "monthly", dayOfMonth: 7, start },
        icon: "dumbbell",
        hue: "apricot",
      },
      {
        id: "antivirus",
        kind: "subscription",
        label: "demo.flow.antivirus",
        amount: E(39.99),
        recurrence: { kind: "yearly", month: Number(addDays(today, 20).slice(5, 7)), day: Number(addDays(today, 20).slice(8, 10)), start },
        icon: "shield",
        hue: "mint",
      },
      {
        id: "language",
        kind: "subscription",
        paused: true,
        label: "demo.flow.language",
        amount: E(6.99),
        recurrence: { kind: "monthly", dayOfMonth: 5, start, end: addDays(today, -25) },
        icon: "languages",
        hue: "peri",
      },
      {
        id: "car-loan",
        kind: "debt",
        debtId: "debt-car",
        label: "demo.flow.carLoan",
        amount: L(18_500),
        recurrence: { kind: "monthly", dayOfMonth: 15, start },
        icon: "car-front",
        hue: "sky",
      },
      {
        id: "card",
        kind: "debt",
        debtId: "debt-card",
        label: "demo.flow.creditCard",
        amount: L(5_000),
        recurrence: { kind: "monthly", dayOfMonth: 21, start },
        icon: "credit-card",
        hue: "coral",
      },
      {
        id: "family",
        kind: "debt",
        debtId: "debt-family",
        label: "demo.flow.familyLoan",
        amount: L(4_000),
        recurrence: { kind: "monthly", dayOfMonth: 5, start },
        icon: "heart-handshake",
        hue: "peri",
      },
    ],
  };

  // Monthly bills that fell due earlier this month were paid on the day, so "this month so far" has an outgoing side.
  const dayNow = Number(today.slice(8));
  ledger.flows = ledger.flows.map((f) =>
    f.kind !== "income" && !f.paused && f.recurrence.kind === "monthly" && f.recurrence.dayOfMonth < dayNow
      ? { ...f, paid: [{ date: on(0, f.recurrence.dayOfMonth), on: on(0, f.recurrence.dayOfMonth) }] }
      : f,
  );

  // Whatever the sample already qualifies for shows as unlocked, spread over the past weeks.
  const earned = newlyEarned(ledger);
  const unlocked = Object.fromEntries(earned.map((code, i) => [code, addDays(today, -(earned.length - i) * 9)]));
  return { ...ledger, trophies: { ...ledger.trophies, unlocked } };
}
