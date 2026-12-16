// Turning a bank CSV into ledger rows: column mapping, date and amount reading,
// and duplicate detection against what the ledger already holds.
import type { CsvTable } from "./csv";
import type { Ledger } from "./ledger";
import type { Currency, Money } from "./money";
import { money, parseAmount } from "./money";
import { addDays, daysBetween, occurrences } from "./recurrence";

export type DateFormat = "YMD" | "DMY" | "MDY";

export interface Mapping {
  date: number | null;
  description: number | null;
  /** One signed amount column, or separate money in / money out columns. */
  mode: "single" | "split";
  amount: number | null;
  moneyIn: number | null;
  moneyOut: number | null;
  /** Some banks show spending as positive numbers. */
  flip: boolean;
  dateFormat: DateFormat;
  currency: Currency;
}

const HINTS = {
  date: /^(date|data|datë|datа|booking date|transaction date|value date|data e transaksionit)$|date|datë|data/i,
  description: /descr|details|detaj|payee|merchant|narrative|memo|reference|përshkrim|pershkrim|emri|name|text/i,
  amount: /^(amount|shuma|vlera|sum|value|amount \(.*\))$|amount|shuma|vlera/i,
  moneyIn: /credit|kredi|money in|paid in|deposit|hyrje|in$/i,
  moneyOut: /debit|money out|paid out|withdraw|dalje|out$/i,
};

/** Guess the mapping from header names (English and Albanian bank exports). */
export function guessMapping(table: CsvTable, currency: Currency): Mapping {
  const find = (re: RegExp, skip: (number | null)[] = []) => {
    const i = table.headers.findIndex((h, idx) => re.test(h.trim()) && !skip.includes(idx));
    return i === -1 ? null : i;
  };
  const date = find(HINTS.date);
  const amount = find(HINTS.amount, [date]);
  const moneyIn = find(HINTS.moneyIn, [date, amount]);
  const moneyOut = find(HINTS.moneyOut, [date, amount, moneyIn]);
  const description = find(HINTS.description, [date, amount, moneyIn, moneyOut]);
  const mode = amount === null && moneyIn !== null && moneyOut !== null ? "split" : "single";
  const dateValues = date === null ? [] : table.rows.map((r) => r[date]);
  return { date, description, mode, amount, moneyIn, moneyOut, flip: false, dateFormat: detectDateFormat(dateValues), currency };
}

const DATE_RE = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/;

/** ISO when the year comes first; otherwise day-first unless a value proves month-first. */
export function detectDateFormat(values: string[]): DateFormat {
  const parts = values.map((v) => v.trim().match(DATE_RE)).filter((m): m is RegExpMatchArray => !!m);
  if (parts.length > 0 && parts.every((m) => m[1].length === 4)) return "YMD";
  if (parts.some((m) => Number(m[2]) > 12)) return "MDY";
  return "DMY";
}

export function parseDate(value: string, format: DateFormat): string | null {
  const m = value.trim().match(DATE_RE);
  if (!m) return null;
  const [yy, mo, d] = format === "YMD" ? [m[1], m[2], m[3]] : format === "DMY" ? [m[3], m[2], m[1]] : [m[3], m[1], m[2]];
  const y = yy.length === 2 ? `20${yy}` : yy;
  if (y.length !== 4) return null;
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

/** Bank amounts: also accepts (12.50) and trailing minus "12.50-" for money out. */
export function readAmount(text: string, currency: Currency): Money | null {
  let s = text.trim();
  if (s === "") return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  } else if (/[-−]$/.test(s)) {
    neg = true;
    s = s.slice(0, -1);
  } else if (/^\+/.test(s)) s = s.slice(1);
  const m = parseAmount(s, currency);
  if (!m) return null;
  return neg ? money(-Math.abs(m.minor), currency) : m;
}

export type RowIssue = "date" | "amount" | "zero";

export interface ImportRow {
  line: number; // 1-based line in the file, counting the header
  date: string | null;
  description: string;
  amount: Money | null; // positive = money in, negative = money out
  issue: RowIssue | null;
  duplicateOf: "ledger" | "file" | null;
}

export function buildRows(table: CsvTable, m: Mapping): ImportRow[] {
  return table.rows.map((r, i) => {
    const cell = (c: number | null) => (c === null ? "" : (r[c] ?? ""));
    const date = parseDate(cell(m.date), m.dateFormat);
    let amount: Money | null;
    if (m.mode === "single") {
      const a = readAmount(cell(m.amount), m.currency);
      amount = a && m.flip ? money(-a.minor, a.currency) : a;
    } else {
      const inn = readAmount(cell(m.moneyIn), m.currency);
      const out = readAmount(cell(m.moneyOut), m.currency);
      amount = inn || out ? money(Math.abs(inn?.minor ?? 0) - Math.abs(out?.minor ?? 0), m.currency) : null;
    }
    const issue: RowIssue | null = !date ? "date" : !amount ? "amount" : amount.minor === 0 ? "zero" : null;
    return { line: i + 2, date, description: cell(m.description), amount, issue, duplicateOf: null };
  });
}

export interface Existing {
  date: string;
  amount: Money; // signed like ImportRow
}

/** What the ledger already records over the last ~13 months: income received and bills that fell due. */
export function existingEntries(ledger: Ledger): Existing[] {
  const from = addDays(ledger.today, -400);
  const out: Existing[] = ledger.received.map((r) => ({ date: r.date, amount: r.amount }));
  for (const f of ledger.flows) {
    if (f.kind === "income" || f.budget) continue;
    for (const d of occurrences(f.recurrence, from, addDays(ledger.today, -1))) {
      if ((f.overdue ?? []).includes(d)) continue;
      out.push({ date: d, amount: money(-f.amount.minor, f.amount.currency) });
    }
  }
  return out;
}

/**
 * A row is a likely duplicate when the ledger already has the same signed amount
 * within a day of it (banks often post a day late), or an earlier row in the
 * file has the same date, amount and description.
 */
export function markDuplicates(rows: ImportRow[], existing: Existing[]): ImportRow[] {
  const seen = new Set<string>();
  const used = new Set<number>();
  return rows.map((row) => {
    if (row.issue || !row.date || !row.amount) return row;
    const key = `${row.date}|${row.amount.minor}|${row.amount.currency}|${row.description.toLowerCase()}`;
    if (seen.has(key)) return { ...row, duplicateOf: "file" };
    seen.add(key);
    const hit = existing.findIndex(
      (e, i) =>
        !used.has(i) &&
        e.amount.currency === row.amount!.currency &&
        e.amount.minor === row.amount!.minor &&
        Math.abs(daysBetween(e.date, row.date!)) <= 1,
    );
    if (hit === -1) return row;
    used.add(hit);
    return { ...row, duplicateOf: "ledger" };
  });
}
