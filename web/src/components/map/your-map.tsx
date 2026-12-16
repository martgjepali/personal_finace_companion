"use client";

import { TROPHIES, unlockedCount } from "@/lib/trophies";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, Languages, Scale, Settings, Trophy } from "lucide-react";
import { ThemeButton } from "@/components/theme-button";
import { usePrefs } from "@/components/providers";
import { useLabel, useLedger } from "@/components/ledger-store";
import { SampleNote } from "@/components/sample-note";
import { markPaid } from "@/lib/edit";
import type { Ledger, Occurrence } from "@/lib/ledger";
import { debtSummary, forecast, monthlySubscriptions, staleAccounts, totalCash } from "@/lib/ledger";
import { convert, formatMoney, formatMoneyParts, localeTag, money } from "@/lib/money";
import { daysBetween } from "@/lib/recurrence";
import { ForecastChart } from "./forecast-chart";
import { IconDot } from "./icon-dot";
import { Segmented } from "./segmented";
import { fmtDay, relativeDayLabel } from "./format";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.985]";

export function YourMap() {
  const { ledger } = useLedger();
  return ledger ? <MapView base={ledger} /> : <MapSkeleton />;
}

function useGreeting() {
  const [part, setPart] = useState<"morning" | "afternoon" | "evening">("evening");
  useEffect(() => {
    const h = new Date().getHours();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPart(h < 12 ? "morning" : h < 18 ? "afternoon" : "evening");
  }, []);
  return part;
}

/**
 * After a week or more away: a kind "welcome back", never a broken streak.
 * Only the day of the last visit is kept (localStorage "pfc.lastVisit").
 */
const LAST_VISIT_KEY = "pfc.lastVisit";
const AWAY_DAYS = 7;
function useWelcomeBack(today: string) {
  const [back, setBack] = useState(false);
  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_VISIT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (last && /^\d{4}-\d{2}-\d{2}$/.test(last) && daysBetween(last, today) >= AWAY_DAYS) setBack(true);
      localStorage.setItem(LAST_VISIT_KEY, today);
    } catch {
      // Storage blocked: skip the greeting.
    }
  }, [today]);
  return back;
}

function MapView({ base }: { base: Ledger }) {
  const { t } = useTranslation();
  const { lang, setLang, currency, setCurrency } = usePrefs();
  const greeting = useGreeting();
  const welcomeBack = useWelcomeBack(base.today);
  const [range, setRange] = useState<30 | 90>(30);
  const [active, setActive] = useState<string[]>([]);
  const { update } = useLedger();
  const labelOf = useLabel();

  // A bill marked paid after the main account was last counted has already
  // left that account, so the map takes it off until the next check-in.
  const ledger = useMemo<Ledger>(() => {
    const [main, ...rest] = base.accounts;
    if (!main) return base;
    const spent = base.flows
      .filter((f) => f.kind !== "income")
      .flatMap((f) => (f.paid ?? []).filter((p) => p.on >= main.balanceDate && p.on <= base.today).map(() => f))
      .reduce((acc, f) => acc + convert(f.amount, main.balance.currency, base.rates).minor, 0);
    return spent ? { ...base, accounts: [{ ...main, balance: money(main.balance.minor - spent, main.balance.currency) }, ...rest] } : base;
  }, [base]);

  const cash = totalCash(ledger, currency);
  const next30 = forecast(ledger, 30, currency);
  const view = range === 30 ? next30 : forecast(ledger, 90, currency);
  const subs = monthlySubscriptions(ledger, currency);
  const debt = debtSummary(ledger, currency);
  const stale = staleAccounts(ledger);
  const label = (key: string) => labelOf(key);

  const timeline = next30.occurrences.filter((o) => !o.flow.budget);
  const markers = view.occurrences.filter(
    (o) => !o.flow.budget && (range === 30 || o.flow.kind === "income" || Math.abs(o.signed.minor) >= 1_000_000),
  );

  const rate = ledger.rates[0];
  const pay = (o: Occurrence) =>
    update((l) => markPaid(l, o.flow.id, o.date), t("expenses.marked", { name: label(o.flow.label) }), { undo: true });
  const parts = formatMoneyParts(cash, lang);
  const lowestDate = fmtDay(view.lowest.date, lang, { weekday: "short", day: "numeric", month: "short" });

  const select = (keys: string[]) => {
    const same = keys.length === active.length && keys.every((k) => active.includes(k));
    setActive(same ? [] : keys);
    document
      .getElementById(`occ-${keys[0]}`)
      ?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const occLabel = (o: Occurrence) =>
    `${label(o.flow.label)}, ${t(`upcoming.kind.${o.flow.kind}`)}, ${formatMoney(o.signed, lang, { signed: true })}, ${relativeDayLabel(o.date, ledger.today, lang, t)}`;

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      {/* Header */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t(`greeting.${greeting}`)}</h1>
          <p className="mt-0.5 text-sm font-semibold text-text-2">
            {fmtDay(ledger.today, lang, { weekday: "long", day: "numeric", month: "long" })}
          </p>
          {welcomeBack && <p className="mt-1 text-sm font-semibold text-text">{t("welcomeBack")}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/trophies"
            className={`flex h-10 items-center gap-1 rounded-full bg-surface px-2.5 text-sm font-bold shadow-card sm:gap-1.5 sm:px-3 hover:bg-surface-2 ${press}`}
            aria-label={t("trophies", { unlocked: unlockedCount(ledger), total: TROPHIES.length })}
          >
            <Trophy className="size-4 text-apricot" strokeWidth={2} aria-hidden />
            <span className="num">
              {unlockedCount(ledger)}/{TROPHIES.length}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "sq" : "en")}
            className={`flex h-10 items-center gap-1 rounded-full bg-surface px-2.5 text-sm font-bold shadow-card sm:gap-1.5 sm:px-3 hover:bg-surface-2 ${press}`}
            aria-label={`${t("lang.label")}: ${lang === "en" ? "Shqip" : "English"}`}
          >
            <Languages className="size-4 text-sky" strokeWidth={2} aria-hidden />
            <span>{lang === "en" ? "SQ" : "EN"}</span>
          </button>
          <ThemeButton className={press} />
          <Link
            href="/settings"
            className={`grid size-10 place-items-center rounded-full bg-surface shadow-card hover:bg-surface-2 ${press}`}
            aria-label={t("nav.settings")}
          >
            <Settings className="size-[1.15rem] text-text-2" strokeWidth={2} aria-hidden />
          </Link>
        </div>
      </header>

      <SampleNote />
      {ledger.accounts.length === 0 && <GetStarted />}

      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem] xl:gap-6">
        <div className="grid min-w-0 content-start gap-4">
          {/* Cash card */}
          <section aria-labelledby="cash-title" className={`${card} p-5 sm:p-6`}>
            <div className="flex items-center justify-between gap-3">
              <h2 id="cash-title" className="text-sm font-semibold text-text-2">
                {t("cash.title")}
              </h2>
              <Segmented
                size="sm"
                label={t("cash.currency")}
                value={currency}
                onChange={setCurrency}
                options={[
                  { value: "ALL", label: "ALL" },
                  { value: "EUR", label: "EUR" },
                ]}
              />
            </div>
            <p className="num mt-2 flex items-baseline font-bold tracking-[-0.04em]" aria-live="polite">
              <span className="text-[2.6rem] leading-none sm:text-5xl">
                {parts.sign}
                {parts.prefix}
                {parts.whole}
              </span>
              {parts.fraction && <span className="text-2xl text-text-3 sm:text-3xl">{parts.fraction}</span>}
              {parts.suffix && <span className="ml-1.5 text-2xl text-text-3 sm:text-3xl">{parts.suffix}</span>}
            </p>
            <Link href="/accounts" className="mt-2 inline-flex items-center gap-0.5 text-sm font-semibold text-text-2 hover:text-text">
              {t("cash.accounts", { count: ledger.accounts.length })}
              <ChevronRight className="size-4" aria-hidden />
            </Link>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <FlowPill dir="in" label={t("cash.in")} sub={t("cash.next30")} amount={formatMoney(next30.moneyIn, lang, { signed: true })} />
              <FlowPill
                dir="out"
                label={t("cash.out")}
                sub={t("cash.next30")}
                amount={formatMoney(money(-next30.moneyOut.minor, currency), lang)}
              />
            </div>
            <p className="num mt-3 text-xs font-medium text-text-3">
              {t("cash.rate", {
                rate: new Intl.NumberFormat(localeTag(lang), { minimumFractionDigits: 2 }).format(rate.rateMicros / 1_000_000),
                date: fmtDay(rate.effectiveDate, lang),
              })}
            </p>
          </section>

          {/* Forecast map: the signature */}
          <section aria-labelledby="fc-title" className={`${card} overflow-hidden p-5 pb-3 sm:p-6 sm:pb-4`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="fc-title" className="text-base font-bold tracking-tight">
                  {t("forecast.title")}
                </h2>
                <p className="mt-1 text-sm text-text-2">
                  {t("forecast.lowest")} <span className="num font-bold text-text">{formatMoney(view.lowest.balance, lang)}</span>{" "}
                  {t("forecast.lowestOn", { date: lowestDate })}
                </p>
              </div>
              <Segmented<30 | 90>
                label={t("forecast.range")}
                value={range}
                onChange={(v) => {
                  setRange(v);
                  setActive([]);
                }}
                options={[
                  { value: 30, label: t("forecast.days", { count: 30 }) },
                  { value: 90, label: t("forecast.days", { count: 90 }) },
                ]}
              />
            </div>
            <div className="mt-3">
              <ForecastChart
                points={view.points}
                markers={markers}
                lowest={{ date: view.lowest.date, balance: view.lowest.balance.minor }}
                currency={currency}
                lang={lang}
                today={ledger.today}
                active={active}
                onSelect={select}
                labelOf={occLabel}
                clusterLabel={(items) => `${items.length}: ${items.map((o) => label(o.flow.label)).join(", ")}`}
                todayLabel={t("forecast.today")}
                ariaLabel={t("forecast.chartLabel", { count: range, amount: formatMoney(view.lowest.balance, lang), date: lowestDate })}
              />
            </div>
            <p className="mt-1 text-xs font-medium text-text-3">{t("forecast.markerHint")}</p>
          </section>

          {/* Load tiles */}
          <div className="grid grid-cols-2 gap-4">
            <Link href="/debts" className={`${card} ${press} group flex flex-col p-5 hover:bg-surface-2`}>
              <div className="flex items-center justify-between">
                <IconDot icon="credit-card" hue="coral" size="sm" />
                <ChevronRight className="size-4 text-text-3 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
              </div>
              <span className="mt-4 text-sm font-semibold text-text-2">{t("tiles.debt")}</span>
              <span className="num mt-0.5 text-xl font-bold tracking-[-0.03em] sm:text-2xl">{formatMoney(debt.balance, lang)}</span>
              <span className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                <span className="block h-full rounded-full bg-lime" style={{ width: `${debt.paidPct}%` }} />
              </span>
              <span className="mt-2 text-xs font-semibold text-text-2">
                {t("tiles.debtPaid", { pct: debt.paidPct })} · {t("tiles.debtCount", { count: debt.count })}
              </span>
            </Link>
            <Link href="/subscriptions" className={`${card} ${press} group flex flex-col p-5 hover:bg-surface-2`}>
              <div className="flex items-center justify-between">
                <IconDot icon="tv" hue="peri" size="sm" />
                <ChevronRight className="size-4 text-text-3 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
              </div>
              <span className="mt-4 text-sm font-semibold text-text-2">{t("tiles.subs")}</span>
              <span className="num mt-0.5 text-xl font-bold tracking-[-0.03em] sm:text-2xl">
                {formatMoney(subs, lang)} <span className="text-sm font-semibold text-text-3">{t("tiles.perMonth")}</span>
              </span>
              <span className="mt-auto pt-3 text-xs font-semibold text-text-2">
                {t("tiles.perYear", { amount: formatMoney(money(subs.minor * 12, currency), lang) })}
              </span>
            </Link>
          </div>
        </div>

        {/* Right column: act on it */}
        <div className="grid min-w-0 content-start gap-4">
          <UpcomingList
            items={timeline}
            today={ledger.today}
            lang={lang}
            active={active}
            onSelect={(k) => setActive((cur) => (cur.length === 1 && cur[0] === k ? [] : [k]))}
            onPaid={pay}
            labelOf={(o) => label(o.flow.label)}
          />
          {stale.map(({ account, age }) => (
            <section
              key={account.id}
              className={`${card} hue-apricot flex items-start gap-3.5 p-4`}
              aria-labelledby={`stale-${account.id}`}
            >
              <span className="icon-dot grid size-10 shrink-0 place-items-center rounded-full" aria-hidden>
                <Scale className="size-[1.15rem]" strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id={`stale-${account.id}`} className="text-sm font-bold leading-snug">
                  {t("reconcile.title", { name: label(account.name), count: age })}
                </h2>
                <p className="mt-0.5 text-[0.8rem] leading-snug text-text-2">{t("reconcile.body")}</p>
              </div>
              <Link
                href="/accounts"
                className={`shrink-0 rounded-full bg-surface-2 px-3.5 py-2 text-xs font-bold hover:bg-surface-3 ${press}`}
              >
                {t("reconcile.action")}
              </Link>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function FlowPill({ dir, label, sub, amount }: { dir: "in" | "out"; label: string; sub: string; amount: string }) {
  const Icon = dir === "in" ? ArrowDownLeft : ArrowUpRight;
  return (
    <div
      className={`${dir === "in" ? "hue-lime" : "hue-peri"} min-w-0 rounded-2xl p-3.5`}
      style={{ background: "color-mix(in oklab, var(--h) var(--tint), var(--surface))" }}
    >
      <div className="flex items-center gap-2">
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-full ${dir === "in" ? "bg-lime text-on-lime" : "bg-peri text-surface"}`}
          aria-hidden
        >
          <Icon className="size-4" strokeWidth={2.3} />
        </span>
        <span className="text-xs font-bold">{label}</span>
      </div>
      <div className={`num mt-2.5 text-lg font-bold leading-tight tracking-[-0.03em] ${dir === "in" ? "text-lime-ink" : ""}`}>{amount}</div>
      <div className="text-[0.7rem] font-medium text-text-2">{sub}</div>
    </div>
  );
}

function UpcomingList({
  items,
  today,
  lang,
  active,
  onSelect,
  onPaid,
  labelOf,
}: {
  items: Occurrence[];
  today: string;
  lang: string;
  active: string[];
  onSelect: (k: string) => void;
  onPaid: (o: Occurrence) => void;
  labelOf: (o: Occurrence) => string;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const LIMIT = 8;
  const shown = expanded ? items : items.slice(0, LIMIT);

  const groups: { day: string; overdue: boolean; items: Occurrence[] }[] = [];
  for (const o of shown) {
    const g = groups.at(-1);
    const groupKey = o.overdue ? "overdue" : o.date;
    if (g && (g.overdue ? "overdue" : g.day) === groupKey) g.items.push(o);
    else groups.push({ day: o.date, overdue: o.overdue, items: [o] });
  }

  return (
    <section aria-labelledby="up-title" className={`${card} p-5 sm:p-6`}>
      <div className="flex items-baseline justify-between">
        <h2 id="up-title" className="text-base font-bold tracking-tight">
          {t("upcoming.title")}
        </h2>
        <span className="text-xs font-semibold text-text-3">{t("cash.next30")}</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-text-2">{t("upcoming.empty")}</p>
      ) : (
        <div className="mt-2">
          {groups.map((g) => (
            <div key={g.overdue ? "overdue" : g.day} className="pt-3">
              <h3 className={`px-1 pb-1.5 text-xs font-bold ${g.overdue ? "text-coral" : "text-text-3"}`}>
                {g.overdue ? t("upcoming.overdue") : relativeDayLabel(g.day, today, lang, t)}
              </h3>
              <ul className="grid gap-1">
                {g.items.map((o) => {
                  const isActive = active.includes(o.key);
                  const late = daysBetween(o.date, today);
                  return (
                    <li key={o.key} id={`occ-${o.key}`}>
                      <div
                        className={`flex items-center gap-3 rounded-2xl p-2 transition-colors duration-150 ${
                          isActive ? "bg-surface-2 ring-2 ring-lime-ink" : "hover:bg-surface-2"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(o.key)}
                          aria-pressed={isActive}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <IconDot icon={o.flow.icon} hue={o.overdue ? "coral" : o.flow.hue} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold">{labelOf(o)}</span>
                            <span className={`block text-xs font-medium ${o.overdue ? "text-coral" : "text-text-2"}`}>
                              {o.overdue ? t("upcoming.overdueDays", { count: late }) : t(`upcoming.kind.${o.flow.kind}`)}
                            </span>
                          </span>
                          <span className={`num shrink-0 text-sm font-bold ${o.signed.minor > 0 ? "text-lime-ink" : ""}`}>
                            {formatMoney(o.signed, lang, { signed: true })}
                          </span>
                        </button>
                      </div>
                      {o.overdue && (
                        <div className="flex justify-end gap-2 pb-1 pl-[3.25rem] pr-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onPaid(o)}
                            className={`flex h-9 items-center gap-1.5 rounded-full bg-lime px-4 text-xs font-bold text-on-lime ${press}`}
                          >
                            <Check className="size-3.5" strokeWidth={2.6} aria-hidden />
                            {t("upcoming.markPaid")}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {items.length > LIMIT && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              className="mt-3 w-full rounded-full bg-surface-2 py-2.5 text-sm font-bold hover:bg-surface-3"
            >
              {expanded ? t("upcoming.less") : t("upcoming.more", { count: items.length - LIMIT })}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** First visit to an empty wallet: where to begin. */
function GetStarted() {
  const { t } = useTranslation();
  const steps = [
    { href: "/accounts", key: "accounts" },
    { href: "/income", key: "income" },
    { href: "/expenses", key: "expenses" },
  ];
  return (
    <section aria-labelledby="start-title" className={`${card} mt-5 p-5 sm:p-6`}>
      <h2 id="start-title" className="text-lg font-bold tracking-[-0.02em]">
        {t("start.title")}
      </h2>
      <p className="mt-1 text-sm text-text-2">{t("start.body")}</p>
      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.key}>
            <Link href={s.href} className={`flex h-full items-center gap-3 rounded-2xl bg-surface-2 p-3.5 hover:bg-surface-3 ${press}`}>
              <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-lime text-sm font-bold text-on-lime">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 text-sm font-bold">{t(`start.${s.key}`)}</span>
              <ChevronRight className="size-4 shrink-0 text-text-2" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function MapSkeleton() {
  const block = "animate-pulse rounded-card bg-surface";
  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8" aria-busy="true">
      <div className="h-4 w-40 animate-pulse rounded-full bg-surface" />
      <div className="mt-2 h-8 w-56 animate-pulse rounded-full bg-surface" />
      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid gap-4">
          <div className={`${block} h-60`} />
          <div className={`${block} h-80`} />
        </div>
        <div className={`${block} h-96`} />
      </div>
    </div>
  );
}
