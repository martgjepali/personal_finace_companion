import { hasLocale, localeTag } from "@/lib/money";
import { daysBetween, parseDay } from "@/lib/recurrence";

const SQ_MONTHS = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"];
const SQ_MONTHS_SHORT = ["jan", "shk", "mar", "pri", "maj", "qer", "korr", "gush", "sht", "tet", "nën", "dhj"];
const SQ_DAYS = ["e diel", "e hënë", "e martë", "e mërkurë", "e enjte", "e premte", "e shtunë"];
const SQ_DAYS_SHORT = ["Die", "Hën", "Mar", "Mër", "Enj", "Pre", "Sht"];

/** Albanian dates without CLDR data: same shapes the sq-AL locale produces. */
function sqFallback(d: Date, opts: Intl.DateTimeFormatOptions) {
  const day = d.getUTCDate();
  const month = opts.month === "long" ? SQ_MONTHS[d.getUTCMonth()] : SQ_MONTHS_SHORT[d.getUTCMonth()];
  const wd = opts.weekday === "long" ? SQ_DAYS[d.getUTCDay()] : opts.weekday ? SQ_DAYS_SHORT[d.getUTCDay()] : "";
  const dayPart = opts.day ? `${day} ` : "";
  return `${wd ? `${wd}, ` : ""}${dayPart}${month}${opts.year ? ` ${d.getUTCFullYear()}` : ""}`;
}

export function fmtDay(day: string, lang: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const d = parseDay(day);
  if (lang === "sq" && !hasLocale("sq-AL")) return sqFallback(d, opts);
  return new Intl.DateTimeFormat(localeTag(lang), { ...opts, timeZone: "UTC" }).format(d);
}

export function relativeDayLabel(day: string, today: string, lang: string, t: (k: string) => string) {
  const diff = daysBetween(today, day);
  if (diff === 0) return t("upcoming.today");
  if (diff === 1) return t("upcoming.tomorrow");
  return fmtDay(day, lang, { weekday: "short", day: "numeric", month: "short" });
}

/** "2029-08" → "Aug 2029" / "gusht 2029". */
export function fmtMonth(yyyyMm: string, lang: string, month: "short" | "long" = "short") {
  const [y, m] = yyyyMm.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  if (lang === "sq" && !hasLocale("sq-AL")) {
    return `${(month === "long" ? SQ_MONTHS : SQ_MONTHS_SHORT)[m - 1]} ${y}`;
  }
  // en-GB writes "Sept"; keep every short month three letters.
  return new Intl.DateTimeFormat(localeTag(lang), { month, year: "numeric", timeZone: "UTC" }).format(d).replace("Sept ", "Sep ");
}

/** "2026-12" → "Dec" / "dhj" (or "December" / "dhjetor" with "long"), no year. */
export function fmtMonthName(yyyyMm: string, lang: string, month: "short" | "long" = "short") {
  const m = Number(yyyyMm.slice(5, 7));
  if (lang === "sq" && !hasLocale("sq-AL")) return (month === "long" ? SQ_MONTHS : SQ_MONTHS_SHORT)[m - 1];
  const d = new Date(Date.UTC(Number(yyyyMm.slice(0, 4)), m - 1, 1));
  return new Intl.DateTimeFormat(localeTag(lang), { month, timeZone: "UTC" }).format(d).replace("Sept", "Sep");
}
