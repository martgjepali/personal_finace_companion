// Settings that live on this device, plus the data export.
// Nothing here talks to a server: preferences sit in localStorage under "pfc.*",
// and exports are built in memory and handed to the browser as a file.

import type { Ledger } from "./ledger";
import { MINOR_PER_MAJOR, type Money } from "./money";
import { addDays, occurrences } from "./recurrence";

export const STORAGE_PREFIX = "pfc.";
export const TZ_STORAGE_KEY = "pfc.tz";
export const NOTIFY_STORAGE_KEY = "pfc.notify";

// ── Notifications ────────────────────────────────────────────────────────────

export const LEAD_DAYS = [1, 3, 7] as const;
export type LeadDays = (typeof LEAD_DAYS)[number];

export interface NotifyPrefs {
  bills: boolean;
  billsLead: LeadDays;
  renewals: boolean;
  checkIn: boolean;
  weekly: boolean;
}

export const NOTIFY_DEFAULTS: NotifyPrefs = { bills: true, billsLead: 3, renewals: true, checkIn: true, weekly: false };

/** Reads stored preferences, keeping only well-formed values and filling the rest with defaults. */
export function readNotify(raw: string | null): NotifyPrefs {
  if (!raw) return { ...NOTIFY_DEFAULTS };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...NOTIFY_DEFAULTS };
  }
  if (typeof parsed !== "object" || parsed === null) return { ...NOTIFY_DEFAULTS };
  const p = parsed as Record<string, unknown>;
  const bool = (k: keyof NotifyPrefs) => (typeof p[k] === "boolean" ? (p[k] as boolean) : (NOTIFY_DEFAULTS[k] as boolean));
  return {
    bills: bool("bills"),
    billsLead: LEAD_DAYS.includes(p.billsLead as LeadDays) ? (p.billsLead as LeadDays) : NOTIFY_DEFAULTS.billsLead,
    renewals: bool("renewals"),
    checkIn: bool("checkIn"),
    weekly: bool("weekly"),
  };
}

// ── Time zone ────────────────────────────────────────────────────────────────

/** Zones offered first; the device's own zone is added when it isn't one of them. */
const COMMON_ZONES = [
  "Europe/Tirane",
  "Europe/Rome",
  "Europe/Athens",
  "Europe/Berlin",
  "Europe/London",
  "Europe/Zurich",
  "Europe/Belgrade",
  "Europe/Skopje",
  "Europe/Istanbul",
  "America/New_York",
];

export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function zoneChoices(device: string): string[] {
  const list = COMMON_ZONES.filter(isTimeZone);
  return isTimeZone(device) && !list.includes(device) ? [device, ...list] : list;
}

/** "GMT+1", "GMT+5:30" or "GMT" for the zone at the given moment. */
export function zoneOffset(tz: string, at: Date): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? "GMT";
}

/** "Europe/New_York" → "New York". */
export function zoneCity(tz: string): string {
  return (tz.split("/").at(-1) ?? tz).replace(/_/g, " ");
}

// ── Export ───────────────────────────────────────────────────────────────────

/** Turns a stored label (an i18n key in demo data) into display text. */
export type Resolve = (label: string) => string;

/** Plain decimal string of a money amount, no grouping: 1099.00 */
export function decimal(m: Money): string {
  const per = MINOR_PER_MAJOR[m.currency];
  const sign = m.minor < 0 ? "-" : "";
  const abs = Math.abs(m.minor);
  const digits = String(per).length - 1;
  return `${sign}${Math.floor(abs / per)}${digits ? "." + String(abs % per).padStart(digits, "0") : ""}`;
}

/**
 * One CSV cell. Quotes when needed, and neutralises text a spreadsheet would run
 * as a formula (=, +, -, @, tab, CR at the start) by prefixing an apostrophe.
 * Numbers we write ourselves are passed through untouched.
 */
export function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  let s = value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface ExportRow {
  date: string;
  type: "income" | "expense" | "subscription" | "debt" | "balance";
  description: string;
  amount: string;
  currency: string;
}

/** Everything that has already happened, newest first: money in, bills due, balance check-ins. */
export function exportRows(ledger: Ledger, resolve: Resolve): ExportRow[] {
  const rows: ExportRow[] = [];
  const flows = new Map(ledger.flows.map((f) => [f.id, f]));
  for (const r of ledger.received) {
    const src = r.sourceId ? flows.get(r.sourceId) : undefined;
    rows.push({
      date: r.date,
      type: "income",
      description: resolve(src?.label ?? r.label ?? ""),
      amount: decimal(r.amount),
      currency: r.amount.currency,
    });
  }
  for (const f of ledger.flows) {
    if (f.kind === "income" || f.budget) continue;
    // Bills already due (the last 13 months); paid or not, they were part of the month.
    for (const d of occurrences(f.recurrence, addDays(ledger.today, -400), ledger.today)) {
      rows.push({
        date: d,
        type: f.kind,
        description: resolve(f.label),
        amount: decimal({ ...f.amount, minor: -f.amount.minor }),
        currency: f.amount.currency,
      });
    }
  }
  for (const a of ledger.accounts) {
    for (const s of [{ date: a.balanceDate, balance: a.balance }, ...a.history]) {
      rows.push({ date: s.date, type: "balance", description: resolve(a.name), amount: decimal(s.balance), currency: s.balance.currency });
    }
  }
  return rows.sort((a, b) => (a.date === b.date ? a.type.localeCompare(b.type) : a.date < b.date ? 1 : -1));
}

export function toCsv(rows: ExportRow[], header: [string, string, string, string, string]): string {
  const lines = [header, ...rows.map((r) => [r.date, r.type, r.description, r.amount, r.currency])];
  // CRLF and a BOM so spreadsheet apps on Windows read UTF-8 (ë, ç) correctly.
  return "\ufeff" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A full copy of the ledger with labels resolved, amounts kept as integer minor units. */
export function toJson(ledger: Ledger, resolve: Resolve, exportedAt: string): string {
  const named = <T extends { label?: string }>(x: T) => (x.label ? { ...x, label: resolve(x.label) } : x);
  return JSON.stringify(
    {
      format: "pfc-export",
      version: 1,
      exportedAt,
      note: "Amounts are integer minor units (1,099 L = 109900).",
      accounts: ledger.accounts.map((a) => ({ ...a, name: resolve(a.name) })),
      flows: ledger.flows.map(named),
      received: ledger.received.map(named),
      debts: ledger.debts.map(named),
      rates: ledger.rates,
    },
    null,
    2,
  );
}

/** Removes every key this app stored on the device. Returns how many were removed. */
export function clearLocalData(storage: Pick<Storage, "length" | "key" | "removeItem">): number {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(STORAGE_PREFIX)) keys.push(k);
  }
  keys.forEach((k) => storage.removeItem(k));
  return keys.length;
}
