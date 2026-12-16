// The free preview of the assistant: no AI model, just rules.
// It reads the wallet, works out what was asked from keywords (English and Albanian),
// and answers with real figures. Replies are structured (i18n keys plus values) so the
// browser renders them in the person's language; nothing here formats text.
//
// When a paid AI model is added later, it replaces `answer()`, not the screen.

import type { Ledger } from "../ledger";
import { debtSummary, forecast, monthSummary, monthlySubscriptions, settle, staleAccounts, totalCash, upcoming } from "../ledger";
import type { Currency, Money } from "../money";
import { convert, money, MINOR_PER_MAJOR } from "../money";
import { breakdown } from "../expenses";
import { activeSubscriptions, monthlyCost } from "../subscriptions";
import { simulatePayoff } from "../payoff";
import { addDays } from "../recurrence";

// ── What the owner can set ──────────────────────────────────────────────────

export interface CustomRule {
  /** Words or phrases; the rule fires when the question contains any of them. */
  keywords: string[];
  reply: string;
}

export interface BotConfig {
  name: string;
  /** Money you always want left over, in major units of `cushionCurrency`. */
  cushion: number;
  cushionCurrency: Currency;
  /** Your own instructions, checked before the built-in rules. */
  rules: CustomRule[];
  /** "ai": Claude reads the question (needs an API key and counts as consent); "rules": keywords only, nothing leaves the app. */
  engine: "ai" | "rules";
}

export const DEFAULT_CONFIG: BotConfig = { name: "Penny", cushion: 0, cushionCurrency: "ALL", rules: [], engine: "rules" };
export const LIMITS = { name: 24, rules: 20, keywords: 8, keyword: 40, reply: 500 } as const;

// ── What comes back ─────────────────────────────────────────────────────────

/**
 * A value the browser formats: money, a day, a label (user text, or an i18n key in sample data),
 * a spending category, one of our own phrases (bot.*), or plain text/number.
 */
export type Val = { money: Money } | { day: string } | { label: string } | { cat: string } | { t: string } | string | number;
export interface Line {
  key: string; // under bot.say.*
  values?: Record<string, Val>;
  /** A short list under the line (accounts, bills, ...). */
  items?: { label: Val; value?: Val; note?: Val }[];
  tone?: "good" | "warn" | "bad";
}
export type Intent =
  | "custom"
  | "help"
  | "status"
  | "balance"
  | "afford"
  | "month"
  | "upcoming"
  | "overdue"
  | "income"
  | "subscriptions"
  | "debts"
  | "payoff"
  | "monthEnd"
  | "lowest"
  | "categories"
  | "ai"
  | "unknown";
export interface Reply {
  intent: Intent;
  lines: Line[];
  /** Follow-up questions to offer as buttons (keys under bot.ask.*). */
  next: string[];
}

// ── Reading the question ────────────────────────────────────────────────────

/** Lower-case, drop accents (ë → e, ç → c) and squeeze spaces so keywords match loosely. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}€.,\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Word stems; a stem matches the start of any word ("borxh" matches "borxhet").
const KEYWORDS: Record<Exclude<Intent, "custom" | "unknown" | "ai">, string[]> = {
  help: ["help", "what can you", "how do i use", "ndihm", "cfare mund", "si te perdor"],
  status: [
    "status",
    "overview",
    "summary",
    "how am i doing",
    "how are my",
    "anything i should",
    "si jam",
    "permbledh",
    "gjendj",
    "si po shkoj",
  ],
  balance: [
    "balance",
    "how much do i have",
    "how much money",
    "money do i have",
    "cash",
    "account",
    "sa para",
    "sa kam",
    "balanc",
    "llogari",
    "parate e mia",
  ],
  afford: ["afford", "can i buy", "can i spend", "should i buy", "perballoj", "te blej", "mund te blej", "mund te shpenzoj", "ia dal"],
  month: [
    "this month",
    "spent",
    "spend",
    "spend so far",
    "came in",
    "went out",
    "earned",
    "kete muaj",
    "shpenzova",
    "harxhova",
    "fitova",
    "hyne",
    "dolen",
  ],
  upcoming: [
    "upcoming",
    "due",
    "bill",
    "next payment",
    "pay next",
    "this week",
    "coming up",
    "to pay",
    "fatur",
    "afat",
    "duhet te paguaj",
    "kete jave",
    "ne vazhdim",
  ],
  overdue: ["overdue", "late", "miss", "forgot", "vones", "harrova", "pa paguar"],
  income: ["salary", "income", "get paid", "payday", "paycheck", "wage", "rrog", "te ardhur", "paguhem"],
  subscriptions: ["subscription", "subscriptions", "netflix", "spotify", "renew", "abonim", "rinovim"],
  debts: ["debt", "loan", "owe", "credit", "borxh", "kredi", "hua", "detyrim"],
  payoff: ["pay off", "payoff", "which debt", "faster", "first", "snowball", "avalanche", "shlyej", "shlyerj", "cilin borxh", "me shpejt"],
  monthEnd: ["end of the month", "end of month", "month end", "end the month", "fund te muajit", "fundin e muajit", "mbyll muajin"],
  lowest: [
    "lowest",
    "go negative",
    "run out",
    "below zero",
    "minus",
    "broke",
    "enough money",
    "mbaroj",
    "negativ",
    "me e ulet",
    "nen zero",
    "mjaftojne",
  ],
  categories: [
    "category",
    "categories",
    "where does my money",
    "where did my money",
    "biggest expense",
    "most money",
    "kategori",
    "ku shkojne",
    "ku shkuan",
    "shpenzimi me i madh",
  ],
};

function hits(q: string, stems: string[]): number {
  let n = 0;
  for (const s of stems) {
    const re = new RegExp(`(^|\\s)${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    if (re.test(q)) n += s.includes(" ") ? 2 : 1; // phrases count more than single words
  }
  return n;
}

/** The amount in a question like "can I afford 30,000?", "30k", "€200" or "200 eur". */
export function findAmount(q: string, fallback: Currency): Money | null {
  const m = q.match(/(€\s*)?(\d{1,3}(?:[ .,]\d{3})+|\d+)(?:[.,](\d{1,2}))?\s*(k|mije|mij)?\s*(eur|euro|€|lek|leke|l\b|all)?/);
  if (!m) return null;
  const whole = Number(m[2].replace(/[ .,]/g, ""));
  if (!Number.isFinite(whole) || whole <= 0) return null;
  const cur: Currency = m[1] || /^(eur|euro|€)$/.test(m[5] ?? "") ? "EUR" : m[5] ? "ALL" : fallback;
  const major = whole * (m[4] ? 1000 : 1) + (m[3] ? Number(m[3].padEnd(2, "0")) / 100 : 0);
  const minor = Math.round(major * MINOR_PER_MAJOR[cur]);
  return minor > 0 && minor < 1e13 ? money(minor, cur) : null;
}

export function detect(question: string, rules: CustomRule[] = []): { intent: Intent; rule?: CustomRule } {
  const q = normalize(question);
  for (const rule of rules) {
    if (rule.keywords.some((k) => k.trim() && q.includes(normalize(k)))) return { intent: "custom", rule };
  }
  let best: Intent = "unknown";
  let score = 0;
  for (const [intent, stems] of Object.entries(KEYWORDS) as [Intent, string[]][]) {
    const s = hits(q, stems);
    if (s > score) [best, score] = [intent, s];
  }
  // "Can I afford a 30,000 L phone this month?" is about affording, whatever else it mentions.
  if (hits(q, KEYWORDS.afford) > 0) return { intent: "afford" };
  return { intent: best };
}

// ── Answering ───────────────────────────────────────────────────────────────

const HORIZON = 30;

export function answer(question: string, raw: Ledger, cur: Currency, config: BotConfig = DEFAULT_CONFIG): Reply {
  const { intent, rule } = detect(question, config.rules);
  if (intent === "custom" && rule) return customReply(rule.reply);
  return answerIntent(intent, raw, cur, config, intent === "afford" ? findAmount(normalize(question), cur) : null);
}

export const customReply = (text: string): Reply => ({
  intent: "custom",
  lines: [{ key: "custom", values: { text } }],
  next: ["status", "balance"],
});

/** The built-in answer for a question already understood (by keywords, or by the AI model). */
export function answerIntent(intent: Intent, raw: Ledger, cur: Currency, config: BotConfig, price: Money | null): Reply {
  const ledger = settle(raw);
  const cushion = convert(
    money(Math.round(config.cushion * MINOR_PER_MAJOR[config.cushionCurrency]), config.cushionCurrency),
    cur,
    ledger.rates,
  );
  const empty = ledger.accounts.length === 0 && ledger.flows.length === 0 && ledger.debts.length === 0;

  if (intent === "help" || intent === "custom" || intent === "ai") return help();
  if (intent === "unknown") return { intent, lines: [{ key: "unknown" }], next: ["status", "balance", "afford", "upcoming"] };
  if (empty) return { intent, lines: [{ key: "emptyWallet" }], next: ["help"] };

  switch (intent) {
    case "status":
      return status(ledger, cur, cushion);
    case "balance":
      return balance(ledger, cur);
    case "afford":
      return afford(ledger, cur, cushion, price);
    case "month":
      return month(ledger, cur);
    case "upcoming":
      return bills(ledger, cur);
    case "overdue":
      return overdue(ledger, cur);
    case "income":
      return income(ledger, cur);
    case "subscriptions":
      return subscriptions(ledger, cur);
    case "debts":
      return debts(ledger, cur);
    case "payoff":
      return payoff(ledger, cur);
    case "monthEnd":
      return monthEnd(ledger, cur, cushion);
    case "lowest":
      return lowest(ledger, cur, cushion);
    case "categories":
      return categories(ledger, cur);
    default:
      return help();
  }
}

/** The first message when the chat opens: a quick check of everything, like a watchful friend. */
export function greet(raw: Ledger, cur: Currency, config: BotConfig = DEFAULT_CONFIG): Reply {
  const r = answer("status", raw, cur, config);
  return { ...r, lines: [{ key: "hello", values: { name: config.name } }, ...r.lines] };
}

const m = (x: Money): Val => ({ money: x });

function help(): Reply {
  return {
    intent: "help",
    lines: [
      {
        key: "help",
        items: ["balance", "afford", "month", "upcoming", "income", "subscriptions", "debts", "lowest"].map((k) => ({
          label: { t: `ask.${k}` },
        })),
      },
    ],
    next: ["status", "balance", "afford"],
  };
}

function status(ledger: Ledger, cur: Currency, cushion: Money): Reply {
  const lines: Line[] = [{ key: "cashNow", values: { amount: m(totalCash(ledger, cur)) } }];
  const late = upcoming(ledger, 0, cur).filter((o) => o.overdue);
  const soon = upcoming(ledger, 3, cur).filter((o) => !o.overdue && o.signed.minor < 0);
  const fc = forecast(ledger, HORIZON, cur);
  const stale = staleAccounts(ledger);
  if (late.length) lines.push({ key: "alertOverdue", tone: "bad", values: { count: late.length } });
  if (fc.lowest.balance.minor < 0) {
    lines.push({ key: "alertNegative", tone: "bad", values: { amount: m(fc.lowest.balance), date: { day: fc.lowest.date } } });
  } else if (cushion.minor > 0 && fc.lowest.balance.minor < cushion.minor) {
    lines.push({
      key: "alertCushion",
      tone: "warn",
      values: { amount: m(fc.lowest.balance), date: { day: fc.lowest.date }, cushion: m(cushion) },
    });
  }
  if (soon.length) {
    lines.push({
      key: "alertSoon",
      tone: "warn",
      values: { count: soon.length },
      items: soon
        .slice(0, 4)
        .map((o) => ({ label: { label: o.flow.label }, value: m(money(-o.signed.minor, cur)), note: { day: o.date } })),
    });
  }
  if (stale.length)
    lines.push({ key: "alertStale", tone: "warn", values: { count: stale.length, name: { label: stale[0].account.name } } });
  if (lines.length === 1)
    lines.push({ key: "allClear", tone: "good", values: { amount: m(fc.lowest.balance), date: { day: fc.lowest.date } } });
  return { intent: "status", lines, next: ["afford", "month", "upcoming"] };
}

function balance(ledger: Ledger, cur: Currency): Reply {
  const stale = new Set(staleAccounts(ledger).map((s) => s.account.id));
  return {
    intent: "balance",
    lines: [
      {
        key: "balance",
        values: { amount: m(totalCash(ledger, cur)), count: ledger.accounts.length },
        items: ledger.accounts.map((a) => ({
          label: { label: a.name },
          value: m(a.balance),
          note: stale.has(a.id) ? { t: "staleNote" } : undefined,
        })),
      },
    ],
    next: ["month", "lowest", "afford"],
  };
}

function afford(ledger: Ledger, cur: Currency, cushion: Money, price: Money | null): Reply {
  if (!price) return { intent: "afford", lines: [{ key: "affordHow" }], next: ["balance", "lowest"] };
  const cost = convert(price, cur, ledger.rates).minor;
  const fc = forecast(ledger, HORIZON, cur);
  const after = fc.lowest.balance.minor - cost;
  const base = { price: m(price), low: m(money(after, cur)), date: { day: fc.lowest.date } };
  if (after >= Math.max(cushion.minor, 0)) {
    return { intent: "afford", lines: [{ key: "affordYes", tone: "good", values: base }], next: ["monthEnd", "upcoming"] };
  }
  // Find the first day it fits: buying then must keep every later balance above the cushion.
  const pts = fc.points;
  const floor = Math.max(cushion.minor, 0);
  let fromIdx = -1;
  for (let i = 1; i < pts.length; i++) {
    const minAfter = Math.min(...pts.slice(i).map((p) => p.balance));
    if (minAfter - cost >= floor) {
      fromIdx = i;
      break;
    }
  }
  const lines: Line[] = [
    after >= 0
      ? { key: "affordTight", tone: "warn", values: { ...base, cushion: m(cushion) } }
      : { key: "affordNo", tone: "bad", values: { ...base, short: m(money(-after, cur)) } },
  ];
  if (fromIdx > 0) lines.push({ key: "affordWait", values: { date: { day: pts[fromIdx].date } } });
  else lines.push({ key: "affordNotSoon", values: { days: HORIZON } });
  return { intent: "afford", lines, next: ["income", "lowest", "categories"] };
}

function month(ledger: Ledger, cur: Currency): Reply {
  const s = monthSummary(ledger, cur);
  return {
    intent: "month",
    lines: [
      { key: "monthSoFar", values: { month: { day: `${ledger.today.slice(0, 7)}-01` }, cameIn: m(s.cameIn), wentOut: m(s.wentOut) } },
      {
        key: "monthStill",
        values: { stillIn: m(s.stillIn), stillOut: m(s.stillOut), end: m(s.endBalance) },
        tone: s.endBalance.minor < 0 ? "bad" : undefined,
      },
    ],
    next: ["categories", "upcoming", "monthEnd"],
  };
}

function bills(ledger: Ledger, cur: Currency): Reply {
  const list = upcoming(ledger, HORIZON, cur).filter((o) => o.signed.minor < 0);
  if (!list.length)
    return { intent: "upcoming", lines: [{ key: "noBills", tone: "good", values: { days: HORIZON } }], next: ["income", "month"] };
  const week = list.filter((o) => o.overdue || o.date <= addDays(ledger.today, 7));
  const shown = (week.length ? week : list).slice(0, 6);
  const total = money(
    (week.length ? week : list).reduce((a, o) => a - o.signed.minor, 0),
    cur,
  );
  return {
    intent: "upcoming",
    lines: [
      {
        key: week.length ? "billsWeek" : "billsLater",
        values: { count: (week.length ? week : list).length, total: m(total) },
        items: shown.map((o) => ({
          label: { label: o.flow.label },
          value: m(money(-o.signed.minor, cur)),
          note: o.overdue ? { t: "lateNote" } : { day: o.date },
        })),
      },
    ],
    next: ["afford", "overdue", "income"],
  };
}

function overdue(ledger: Ledger, cur: Currency): Reply {
  const late = upcoming(ledger, 0, cur).filter((o) => o.overdue);
  if (!late.length) return { intent: "overdue", lines: [{ key: "noOverdue", tone: "good" }], next: ["upcoming", "status"] };
  return {
    intent: "overdue",
    lines: [
      {
        key: "overdueList",
        tone: "bad",
        values: { count: late.length },
        items: late.map((o) => ({ label: { label: o.flow.label }, value: m(money(Math.abs(o.signed.minor), cur)), note: { day: o.date } })),
      },
    ],
    next: ["balance", "upcoming"],
  };
}

function income(ledger: Ledger, cur: Currency): Reply {
  const next = upcoming(ledger, 60, cur).filter((o) => o.flow.kind === "income" && !o.overdue);
  const s = monthSummary(ledger, cur);
  const lines: Line[] = [{ key: "incomeSoFar", values: { amount: m(s.cameIn) } }];
  if (next.length) {
    lines.push({
      key: "incomeNext",
      values: { name: { label: next[0].flow.label }, amount: m(next[0].signed), date: { day: next[0].date } },
      items: next.slice(1, 4).map((o) => ({ label: { label: o.flow.label }, value: m(o.signed), note: { day: o.date } })),
    });
  } else lines.push({ key: "incomeNone" });
  return { intent: "income", lines, next: ["afford", "month"] };
}

function subscriptions(ledger: Ledger, cur: Currency): Reply {
  const subs = activeSubscriptions(ledger)
    .map((f) => ({ f, cost: monthlyCost(f, cur, ledger) }))
    .sort((a, b) => b.cost.minor - a.cost.minor);
  if (!subs.length) return { intent: "subscriptions", lines: [{ key: "noSubs" }], next: ["categories", "month"] };
  const monthly = monthlySubscriptions(ledger, cur);
  return {
    intent: "subscriptions",
    lines: [
      {
        key: "subs",
        values: { count: subs.length, monthly: m(monthly), yearly: m(money(monthly.minor * 12, cur)) },
        items: subs.slice(0, 5).map(({ f, cost }) => ({ label: { label: f.label }, value: m(cost), note: { t: "perMonth" } })),
      },
    ],
    next: ["categories", "afford"],
  };
}

function debts(ledger: Ledger, cur: Currency): Reply {
  if (!ledger.debts.length) return { intent: "debts", lines: [{ key: "noDebts", tone: "good" }], next: ["status"] };
  const d = debtSummary(ledger, cur);
  return {
    intent: "debts",
    lines: [
      {
        key: "debts",
        values: { count: d.count, amount: m(d.balance), pct: d.paidPct },
        items: ledger.debts.map((x) => ({
          label: { label: x.label },
          value: m(x.currentBalance),
          note: `${(x.rateBp / 100).toFixed(1)}%`,
        })),
      },
    ],
    next: ["payoff", "upcoming"],
  };
}

function payoff(ledger: Ledger, cur: Currency): Reply {
  if (!ledger.debts.length) return { intent: "payoff", lines: [{ key: "noDebts", tone: "good" }], next: ["status"] };
  const input = ledger.debts.map((x) => ({
    id: x.id,
    balance: convert(x.currentBalance, cur, ledger.rates).minor,
    rateBp: x.rateBp,
    minPayment: convert(x.minPayment, cur, ledger.rates).minor,
  }));
  const ava = simulatePayoff(input, 0, "avalanche");
  const snow = simulatePayoff(input, 0, "snowball");
  const order = [...ledger.debts].sort((a, b) => b.rateBp - a.rateBp || a.currentBalance.minor - b.currentBalance.minor);
  const saved = snow.totalInterest - ava.totalInterest;
  return {
    intent: "payoff",
    lines: [
      {
        key: "payoffOrder",
        values: { first: { label: order[0].label } },
        items: order.map((x, i) => ({ label: { label: x.label }, value: `${(x.rateBp / 100).toFixed(1)}%`, note: `#${i + 1}` })),
      },
      ava.months === null
        ? { key: "payoffNever", tone: "bad" }
        : { key: saved > 0 ? "payoffSaves" : "payoffMonths", values: { months: ava.months, saved: m(money(saved, cur)) } },
    ],
    next: ["debts", "afford"],
  };
}

function monthEnd(ledger: Ledger, cur: Currency, cushion: Money): Reply {
  const s = monthSummary(ledger, cur);
  const tone = s.endBalance.minor < 0 ? "bad" : s.endBalance.minor < cushion.minor ? "warn" : "good";
  return {
    intent: "monthEnd",
    lines: [
      {
        key: "monthEnd",
        tone,
        values: { amount: m(s.endBalance), date: { day: s.monthEnd }, stillIn: m(s.stillIn), stillOut: m(s.stillOut) },
      },
    ],
    next: ["lowest", "afford"],
  };
}

function lowest(ledger: Ledger, cur: Currency, cushion: Money): Reply {
  const fc = forecast(ledger, HORIZON, cur);
  const low = fc.lowest;
  const key =
    low.balance.minor < 0 ? "lowestNegative" : cushion.minor > 0 && low.balance.minor < cushion.minor ? "lowestCushion" : "lowestOk";
  const tone = key === "lowestNegative" ? "bad" : key === "lowestCushion" ? "warn" : "good";
  return {
    intent: "lowest",
    lines: [{ key, tone, values: { amount: m(low.balance), date: { day: low.date }, days: HORIZON, cushion: m(cushion) } }],
    next: ["upcoming", "afford"],
  };
}

function categories(ledger: Ledger, cur: Currency): Reply {
  const slices = breakdown(ledger, ledger.today.slice(0, 7), cur);
  if (!slices.length) return { intent: "categories", lines: [{ key: "noSpending" }], next: ["month"] };
  const total = slices.reduce((a, s) => a + s.total.minor, 0);
  return {
    intent: "categories",
    lines: [
      {
        key: "categories",
        values: { total: m(money(total, cur)), top: { cat: slices[0].category } },
        items: slices.map((s) => ({
          label: { cat: s.category },
          value: m(s.total),
          note: `${Math.round((s.total.minor / total) * 100)}%`,
        })),
      },
    ],
    next: ["subscriptions", "afford"],
  };
}
