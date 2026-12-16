// Money is always an integer count of minor units plus an ISO 4217 code.
// Never use floats for stored amounts; conversion rounds once, at the edge.

export type Currency = "ALL" | "EUR";

export interface Money {
  minor: number; // integer minor units (qindarka / cents)
  currency: Currency;
}

export const MINOR_PER_MAJOR: Record<Currency, number> = {
  ALL: 100,
  EUR: 100,
};

/** Dated, user-entered rate. `rateMicros` = quote units per 1 base unit × 1,000,000. */
export interface ExchangeRate {
  base: Currency;
  quote: Currency;
  rateMicros: number;
  effectiveDate: string; // ISO date (UTC)
}

export function money(minor: number, currency: Currency): Money {
  if (!Number.isInteger(minor)) {
    throw new Error("Money must be an integer number of minor units");
  }
  return { minor, currency };
}

export function convert(
  amount: Money,
  to: Currency,
  rates: ExchangeRate[],
): Money {
  if (amount.currency === to) return amount;
  const direct = rates.find((r) => r.base === amount.currency && r.quote === to);
  if (direct) {
    return money(Math.round((amount.minor * direct.rateMicros) / 1_000_000), to);
  }
  const inverse = rates.find((r) => r.base === to && r.quote === amount.currency);
  if (inverse) {
    return money(Math.round((amount.minor * 1_000_000) / inverse.rateMicros), to);
  }
  throw new Error(`No exchange rate for ${amount.currency}→${to}`);
}

export function sum(amounts: Money[], to: Currency, rates: ExchangeRate[]): Money {
  return money(
    amounts.reduce((acc, a) => acc + convert(a, to, rates).minor, 0),
    to,
  );
}

const LOCALE_TAG: Record<string, string> = { en: "en-GB", sq: "sq-AL" };

const supported = new Map<string, boolean>();

/** True when this runtime ships CLDR data for the tag (some embedded browsers lack Albanian). */
export function hasLocale(tag: string): boolean {
  if (!supported.has(tag)) {
    supported.set(tag, Intl.NumberFormat.supportedLocalesOf([tag]).length > 0);
  }
  return supported.get(tag)!;
}

/** Locale for formatting. Albanian falls back to French number style (1 234,56), which matches it. */
export function localeTag(lang: string): string {
  const tag = LOCALE_TAG[lang] ?? "en-GB";
  if (lang === "sq" && !hasLocale(tag)) return "fr-FR";
  return tag;
}

interface FormatOptions {
  signed?: boolean; // prefix + for positive
  compact?: boolean;
}

/** Lek shows whole units with an "L" suffix; euro shows cents with €. */
export function formatMoney(
  amount: Money,
  lang: string,
  { signed = false, compact = false }: FormatOptions = {},
): string {
  const tag = localeTag(lang);
  const major = amount.minor / MINOR_PER_MAJOR[amount.currency];
  const abs = Math.abs(major);
  const sign = major < 0 ? "−" : signed && major > 0 ? "+" : "";

  if (amount.currency === "ALL") {
    const n = new Intl.NumberFormat(tag, {
      maximumFractionDigits: compact && abs >= 10_000 ? 1 : 0,
      notation: compact && abs >= 10_000 ? "compact" : "standard",
    }).format(abs);
    return `${sign}${n} L`;
  }
  const n = new Intl.NumberFormat(tag, {
    style: "currency",
    currency: amount.currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: compact ? 0 : 2,
    maximumFractionDigits: compact ? 0 : 2,
    notation: compact && abs >= 10_000 ? "compact" : "standard",
  }).format(abs);
  return `${sign}${n}`;
}

/** Split for display: big whole part, small decimal part (like "273,076" + ".50"). */
export function formatMoneyParts(amount: Money, lang: string) {
  const tag = localeTag(lang);
  const major = Math.abs(amount.minor) / MINOR_PER_MAJOR[amount.currency];
  const whole = Math.floor(major);
  const cents = Math.abs(amount.minor) % MINOR_PER_MAJOR[amount.currency];
  const sign = amount.minor < 0 ? "−" : "";
  const wholeStr = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(whole);
  const decimalSep = new Intl.NumberFormat(tag).formatToParts(1.1).find((p) => p.type === "decimal")?.value ?? ".";
  return {
    sign,
    // Albanian writes the euro sign after the amount (2 803,66 €); English before it.
    prefix: amount.currency === "EUR" && lang !== "sq" ? "€" : "",
    whole: wholeStr,
    fraction: amount.currency === "EUR" ? `${decimalSep}${String(cents).padStart(2, "0")}` : "",
    suffix: amount.currency === "ALL" ? "L" : lang === "sq" ? "€" : "",
  };
}

/**
 * Read an amount someone typed ("1,234.50", "1 234,50", "−200", "9500")
 * into integer minor units, without going through floating point.
 * A separator followed by one or two final digits is the decimal mark;
 * anything else is grouping. Returns null when it isn't a number.
 */
export function parseAmount(text: string, currency: Currency): Money | null {
  let s = text.trim().replace(/[\s\u00a0\u202f'’]/g, "").replace(/[€L]|ALL|EUR|lek[ëe]?/gi, "");
  let sign = 1;
  if (/^[-−]/.test(s)) {
    sign = -1;
    s = s.slice(1);
  }
  if (!/^[0-9.,]+$/.test(s) || !/[0-9]/.test(s) || s.length > 18) return null;
  let intPart = s;
  let frac = "";
  const m = s.match(/^(.*)([.,])(\d{1,2})$/);
  if (m) {
    // The decimal mark can't also be the grouping mark ("12.345.6").
    if (m[1].includes(m[2])) return null;
    intPart = m[1];
    frac = m[3];
  }
  if (/[.,]/.test(intPart)) {
    // Grouping must be in threes: 1,234,567 or 1.234.567.
    if (!/^\d{1,3}([.,]\d{3})*$/.test(intPart)) return null;
    intPart = intPart.replace(/[.,]/g, "");
  }
  if (intPart === "") intPart = "0";
  const minor = Number(intPart) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return money(sign * minor || 0, currency);
}
