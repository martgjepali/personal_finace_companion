"use client";

import { useMemo, useState } from "react";
import { useLabel, useLedger } from "@/components/ledger-store";
import { AddButton, EditButton, SampleNote } from "@/components/sample-note";
import { DebtEditor } from "@/components/editor/editors";
import { useTranslation } from "react-i18next";
import { PartyPopper } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { IconDot } from "@/components/map/icon-dot";
import { Segmented } from "@/components/map/segmented";
import { fmtMonth } from "@/components/map/format";
import type { Debt, Hue, Ledger } from "@/lib/ledger";
import type { Currency } from "@/lib/money";
import { convert, formatMoney, localeTag, money, sum } from "@/lib/money";
import { addMonths, simulatePayoff, type Strategy } from "@/lib/payoff";
import { MeltChart } from "./melt-chart";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

// Slider range per display currency, in major units.
const EXTRA: Record<Currency, { max: number; step: number }> = {
  ALL: { max: 30_000, step: 500 },
  EUR: { max: 300, step: 5 },
};

export function DebtsView() {
  const { ledger } = useLedger();
  const [editor, setEditor] = useState<{ debt?: Debt } | null>(null);
  if (!ledger) return <Skeleton />;
  return (
    <>
      {ledger.debts.length === 0 ? <Empty onAdd={() => setEditor({})} /> : <Plan ledger={ledger} onEdit={(debt) => setEditor({ debt })} />}
      {editor && <DebtEditor debt={editor.debt} onClose={() => setEditor(null)} />}
    </>
  );
}

function Plan({ ledger, onEdit }: { ledger: Ledger; onEdit: (d?: Debt) => void }) {
  const { t } = useTranslation();
  const label = useLabel();
  const { lang, currency } = usePrefs();
  const [extraMajor, setExtraMajor] = useState(5_000);
  const [extraCurrency, setExtraCurrency] = useState<Currency>("ALL");
  const [strategy, setStrategy] = useState<Strategy>("snowball");
  const [active, setActive] = useState<string | null>(null);

  // Keep the chosen extra when the display currency changes, snapped to that currency's step.
  if (extraCurrency !== currency) {
    const asMinor = convert(money(extraMajor * 100, extraCurrency), currency, ledger.rates).minor;
    const step = EXTRA[currency].step;
    setExtraMajor(Math.min(EXTRA[currency].max, Math.round(asMinor / 100 / step) * step));
    setExtraCurrency(currency);
  }

  const debts = ledger.debts;
  const inputs = useMemo(
    () =>
      debts.map((d) => ({
        id: d.id,
        balance: convert(d.currentBalance, currency, ledger.rates).minor,
        rateBp: d.rateBp,
        minPayment: convert(d.minPayment, currency, ledger.rates).minor,
      })),
    [debts, currency, ledger.rates],
  );
  const extra = extraMajor * 100;
  const plan = useMemo(() => {
    const r = simulatePayoff(inputs, extra, strategy);
    // A plan that never finishes would draw decades of flat line; show ten years.
    return r.months === null ? { ...r, series: r.series.slice(0, 121) } : r;
  }, [inputs, extra, strategy]);
  const baseline = useMemo(() => simulatePayoff(inputs, 0, strategy), [inputs, strategy]);

  const startMonth = ledger.today.slice(0, 7);
  const freeMonth = plan.months === null ? null : addMonths(startMonth, plan.months);
  const sooner = plan.months !== null && baseline.months !== null ? baseline.months - plan.months : null;
  const saved = baseline.totalInterest - plan.totalInterest;

  const left = sum(
    debts.map((d) => d.currentBalance),
    currency,
    ledger.rates,
  );
  const original = sum(
    debts.map((d) => d.originalPrincipal),
    currency,
    ledger.rates,
  );
  const paidPct = original.minor > 0 ? Math.round((1 - left.minor / original.minor) * 100) : 0;

  // Longest-running debt at the bottom of the stack, so bands melt off the top.
  const order = [...debts].sort((a, b) => (plan.perDebt[b.id].months ?? Infinity) - (plan.perDebt[a.id].months ?? Infinity));
  const cardsOrder = [...order].reverse();
  // Colours follow the stored debts, not the payoff order, so they never shift with the method.
  const hues = useMemo(() => chartHues(debts), [debts]);
  const name = (d: Debt) => label(d.label);
  const { max, step } = EXTRA[currency];
  const fill = `${(extraMajor / max) * 100}%`;

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("debts.title")}</h1>
          <p className="mt-0.5 text-sm font-semibold text-text-2">{t("debts.count", { count: debts.length })}</p>
        </div>
        <AddButton label={t("debts.add")} onClick={() => onEdit()} primary />
      </header>
      <SampleNote />

      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem] xl:gap-6">
        {/* Plan: the debt-free date, the melting chart and the two levers */}
        <section aria-labelledby="free-title" className={`${card} min-w-0 p-5 sm:p-6`}>
          <h2 id="free-title" className="text-sm font-semibold text-text-2">
            {t("debts.freeBy")}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-start gap-x-4 gap-y-1">
            <p className="num text-[clamp(1.9rem,9.5vw,3rem)] font-bold leading-none tracking-[-0.04em] first-letter:uppercase">
              {freeMonth ? fmtMonth(freeMonth, lang, "long") : t("debts.notYet")}
            </p>
            {sooner !== null && sooner > 0 && <p className="text-sm font-bold text-lime-ink">{t("debts.sooner", { count: sooner })}</p>}
          </div>
          <p className="num mt-2 text-sm text-text-2">{t("debts.left", { amount: formatMoney(left, lang), pct: paidPct })}</p>
          {plan.months === null && <p className="mt-3 rounded-2xl bg-surface-2 p-3 text-sm text-text-2">{t("debts.stalled")}</p>}

          <div className="mt-4">
            <MeltChart
              series={plan.series}
              order={order.map((d) => ({ id: d.id, hue: hues[d.id], label: name(d) }))}
              startMonth={startMonth}
              freeMonth={freeMonth}
              lang={lang}
              currency={currency}
              active={active}
              nowLabel={t("debts.now")}
              ariaLabel={freeMonth ? t("debts.chartLabel", { date: fmtMonth(freeMonth, lang, "long") }) : t("debts.notYet")}
            />
          </div>
          {debts.length > 1 && (
            <ul className="-mx-1.5 mt-2 flex flex-wrap gap-x-0.5 gap-y-1" aria-label={t("debts.yours")}>
              {cardsOrder.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setActive((a) => (a === d.id ? null : d.id))}
                    aria-pressed={active === d.id}
                    aria-label={t("debts.highlight", { name: name(d) })}
                    className={`hue-${hues[d.id]} flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold transition-colors duration-150 ${
                      active === d.id ? "bg-surface-3 text-text" : "text-text-2 hover:bg-surface-2"
                    }`}
                  >
                    <span className="size-2 rounded-full" style={{ background: "var(--h)" }} aria-hidden />
                    {name(d)}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 border-t border-line pt-5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="extra" className="text-sm font-bold">
                {t("debts.extra")}
              </label>
              <span className="num text-base font-bold">{formatMoney(money(extra, currency), lang, { signed: true })}</span>
            </div>
            <input
              id="extra"
              type="range"
              className="range mt-2"
              min={0}
              max={max}
              step={step}
              value={extraMajor}
              onChange={(e) => setExtraMajor(Number(e.target.value))}
              aria-valuetext={formatMoney(money(extra, currency), lang)}
              style={{ ["--fill" as string]: fill }}
            />
            <div className="num flex justify-between text-[0.7rem] font-semibold text-text-3">
              <span>{formatMoney(money(0, currency), lang)}</span>
              <span>{formatMoney(money(max * 100, currency), lang)}</span>
            </div>

            {debts.length > 1 && (
              <div className="mt-5">
                <p className="text-sm font-bold" id="method-label">
                  {t("debts.method")}
                </p>
                <div className="mt-2">
                  <Segmented<Strategy>
                    label={t("debts.method")}
                    value={strategy}
                    onChange={setStrategy}
                    options={[
                      { value: "snowball", label: t("debts.snowball") },
                      { value: "avalanche", label: t("debts.avalanche") },
                    ]}
                  />
                </div>
                <p className="mt-2 max-w-[60ch] text-[0.8rem] leading-snug text-text-2">
                  {t(strategy === "snowball" ? "debts.snowballHelp" : "debts.avalancheHelp")}
                </p>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-surface-2 p-3.5">
                <div className="text-xs font-bold text-text-2">{t("debts.interest")}</div>
                <div className="num mt-1 text-lg font-bold tracking-[-0.03em]">
                  {formatMoney(money(plan.totalInterest, currency), lang)}
                </div>
              </div>
              <div
                className="hue-lime rounded-2xl p-3.5"
                style={{ background: "color-mix(in oklab, var(--h) var(--tint), var(--surface))" }}
              >
                <div className="text-xs font-bold text-text-2">{t("debts.savedTitle")}</div>
                <div className="num mt-1 text-lg font-bold tracking-[-0.03em] text-lime-ink">
                  {formatMoney(money(Math.max(saved, 0), currency), lang)}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Debts, in the order they get paid off */}
        <section aria-labelledby="yours-title" className="min-w-0">
          <h2 id="yours-title" className="px-1 text-base font-bold tracking-tight">
            {t("debts.yours")}
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {cardsOrder.map((d) => {
              const bal = convert(d.currentBalance, currency, ledger.rates);
              const orig = convert(d.originalPrincipal, currency, ledger.rates);
              const pct = orig.minor > 0 ? Math.round((1 - bal.minor / orig.minor) * 100) : 0;
              const months = plan.perDebt[d.id].months;
              const isActive = active === d.id;
              return (
                <li key={d.id} className="relative">
                  <span className="absolute right-2 top-2 z-10">
                    <EditButton label={t("edit.editItem", { name: name(d) })} onClick={() => onEdit(d)} />
                  </span>
                  <button
                    type="button"
                    onClick={() => setActive((a) => (a === d.id ? null : d.id))}
                    aria-pressed={isActive}
                    className={`${card} flex w-full items-start gap-3.5 p-4 pr-12 text-left transition-[transform,background-color] duration-150 ease-out active:scale-[0.985] ${
                      isActive ? "bg-surface-2 ring-2 ring-lime-ink" : "hover:bg-surface-2"
                    }`}
                  >
                    <IconDot icon={d.icon} hue={hues[d.id]} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-bold">{name(d)}</span>
                        <span className="num shrink-0 text-base font-bold tracking-[-0.02em]">{formatMoney(bal, lang)}</span>
                      </span>
                      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                        <span className="block h-full rounded-full bg-lime" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="mt-2 flex items-baseline justify-between gap-2 text-xs font-semibold">
                        <span className="text-text-2">{t("debts.paidPct", { pct })}</span>
                        <span className={months === null ? "text-text-2" : "text-text"}>
                          {months === null
                            ? t("debts.never")
                            : t("debts.paidOffOn", { date: fmtMonth(addMonths(startMonth, months), lang) })}
                        </span>
                      </span>
                      <span className="num mt-1 block text-xs text-text-2">
                        {d.rateBp > 0
                          ? t("debts.rate", {
                              rate: new Intl.NumberFormat(localeTag(lang), { maximumFractionDigits: 2 }).format(d.rateBp / 100),
                            })
                          : t("debts.noInterest")}
                        {" · "}
                        {t("debts.perMonth", { amount: formatMoney(convert(d.minPayment, currency, ledger.rates), lang) })}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

// Chart colours: keep each debt's own hue when it is free, never lime (the one
// signal), coral at most once, then cycle the calm pastels.
const CALM: Hue[] = ["sky", "peri", "mint", "apricot"];
function chartHues(debts: Debt[]): Record<string, Hue> {
  const out: Record<string, Hue> = {};
  const used = new Set<Hue>();
  debts.forEach((d) => {
    if (d.hue !== "lime" && !used.has(d.hue)) {
      out[d.id] = d.hue;
      used.add(d.hue);
    }
  });
  let k = 0;
  debts.forEach((d) => {
    if (out[d.id]) return;
    const free = CALM.find((h) => !used.has(h));
    const hue = free ?? CALM[k++ % CALM.length];
    out[d.id] = hue;
    used.add(hue);
  });
  return out;
}

function Empty({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-6 text-center">
      <div>
        <span className="hue-lime icon-dot mx-auto grid size-16 place-items-center rounded-full" aria-hidden>
          <PartyPopper className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{t("debts.emptyTitle")}</h1>
        <p className="mt-2 text-sm text-text-2">{t("debts.emptyBody")}</p>
        <button
          type="button"
          onClick={onAdd}
          className={`mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
        >
          {t("debts.emptyCta")}
        </button>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8" aria-busy="true">
      <div className="h-7 w-32 animate-pulse rounded-full bg-surface" />
      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="h-[34rem] animate-pulse rounded-card bg-surface" />
        <div className="h-80 animate-pulse rounded-card bg-surface" />
      </div>
    </div>
  );
}
