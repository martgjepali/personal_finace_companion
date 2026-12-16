// Monthly view of spending: which bills fall in a month, which are paid,
// and how the month splits into categories.
import type { Flow, Hue, Ledger } from "./ledger";
import type { Currency, Money } from "./money";
import { convert, money } from "./money";
import { addDays, occurrences } from "./recurrence";
import { addMonths } from "./payoff";

export type Category = "home" | "bills" | "groceries" | "subscriptions" | "other";

export const CATEGORIES: Record<Category, { icon: string; hue: Hue | "neutral" }> = {
  home: { icon: "home", hue: "peri" },
  bills: { icon: "zap", hue: "sky" },
  groceries: { icon: "shopping-basket", hue: "mint" },
  subscriptions: { icon: "repeat", hue: "apricot" },
  other: { icon: "circle-dollar-sign", hue: "neutral" },
};

export function categoryOf(flow: Flow): Category {
  if (flow.kind === "subscription") return "subscriptions";
  return flow.category ?? "other";
}

export const isSpending = (f: Flow) => f.kind === "expense" || f.kind === "subscription";

export type Status = "paid" | "due" | "overdue";

export interface MonthItem {
  key: string; // `${flow.id}:${date}`, the same key Your Map uses for "Mark paid"
  flow: Flow;
  date: string;
  amount: Money;
  status: Status;
}

export function monthBounds(month: string) {
  return { start: `${month}-01`, end: addDays(`${addMonths(month, 1)}-01`, -1) };
}

/**
 * Bills (expenses, not subscriptions or day-to-day budgets) due in a month.
 * Due dates before today count as paid unless they are listed as overdue;
 * overdue bills from earlier months are carried into the month too.
 */
export function monthItems(ledger: Ledger, month: string, paid: ReadonlySet<string> = new Set()): MonthItem[] {
  const { start, end } = monthBounds(month);
  const out: MonthItem[] = [];
  for (const flow of ledger.flows.filter((f) => f.kind === "expense" && !f.budget)) {
    const overdue = new Set(flow.overdue ?? []);
    const marked = new Set((flow.paid ?? []).map((p) => p.date));
    const dates = new Set([...occurrences(flow.recurrence, start, end), ...[...overdue].filter((d) => d < start)]);
    // A bill from an earlier month paid this month shows here as paid.
    for (const p of flow.paid ?? []) if (p.date < start && p.on >= start && p.on <= end) dates.add(p.date);
    for (const date of dates) {
      const key = `${flow.id}:${date}`;
      const status: Status = paid.has(key) || marked.has(date) ? "paid" : overdue.has(date) ? "overdue" : date < ledger.today ? "paid" : "due";
      out.push({ key, flow, date, amount: flow.amount, status });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.flow.id.localeCompare(b.flow.id)));
}

export interface Slice {
  category: Category;
  total: Money;
  flows: { flow: Flow; total: Money }[];
}

/** Everything planned for the month (bills, budgets, subscriptions), by category, largest first. */
export function breakdown(ledger: Ledger, month: string, to: Currency): Slice[] {
  const { start, end } = monthBounds(month);
  const by = new Map<Category, Slice>();
  for (const flow of ledger.flows.filter(isSpending)) {
    const dates = new Set([...occurrences(flow.recurrence, start, end), ...(flow.overdue ?? []).filter((d) => d < start)]);
    if (dates.size === 0) continue;
    const each = convert(flow.amount, to, ledger.rates).minor;
    const total = money(each * dates.size, to);
    const cat = categoryOf(flow);
    const slice = by.get(cat) ?? { category: cat, total: money(0, to), flows: [] };
    slice.total = money(slice.total.minor + total.minor, to);
    slice.flows.push({ flow, total });
    by.set(cat, slice);
  }
  return [...by.values()].sort((a, b) => b.total.minor - a.total.minor);
}
