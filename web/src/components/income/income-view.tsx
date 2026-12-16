"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Wallet } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { newId, useLabel, useLedger } from "@/components/ledger-store";
import { AddButton, EditButton, SampleNote } from "@/components/sample-note";
import { EntryEditor, FlowEditor } from "@/components/editor/editors";
import { saveEntry } from "@/lib/edit";
import { IconDot } from "@/components/map/icon-dot";
import { AmountForm } from "@/components/amount-form";
import { fmtDay, fmtMonth, fmtMonthName } from "@/components/map/format";
import { expectedThisMonth, incomeByMonth, monthOf, type Flow, type IncomeEntry, type Ledger } from "@/lib/ledger";
import { convert, formatMoney, money, sum } from "@/lib/money";
import { addMonths } from "@/lib/payoff";
import { MonthBars } from "./month-bars";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const MONTHS_SHOWN = 6;

type Editor = { type: "source"; flow?: Flow } | { type: "entry"; entry?: IncomeEntry; sourceId?: string } | null;

export function IncomeView() {
  const { ledger } = useLedger();
  const [editor, setEditor] = useState<Editor>(null);
  if (!ledger) return <Skeleton />;
  const empty = !ledger.flows.some((f) => f.kind === "income") && ledger.received.length === 0;
  return (
    <>
      {empty ? <Empty onAdd={() => setEditor({ type: "source" })} /> : <Income ledger={ledger} onEdit={setEditor} />}
      {editor?.type === "source" && <FlowEditor kind="income" flow={editor.flow} onClose={() => setEditor(null)} />}
      {editor?.type === "entry" && <EntryEditor entry={editor.entry} sourceId={editor.sourceId} onClose={() => setEditor(null)} />}
    </>
  );
}

function Income({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editor) => void }) {
  const { t } = useTranslation();
  const { lang, currency } = usePrefs();
  const { update } = useLedger();
  const label = useLabel();
  const [editing, setEditing] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (fresh) document.getElementById(`rcv-${fresh}`)?.focus();
  }, [fresh]);

  const sources = ledger.flows.filter((f) => f.kind === "income");
  const thisMonth = monthOf(ledger.today);
  const lastMonth = addMonths(thisMonth, -1);
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => addMonths(thisMonth, i - (MONTHS_SHOWN - 1)));
  const totals = incomeByMonth(ledger, months, currency);
  const expected = expectedThisMonth(ledger);
  const expectedSum = sum(
    expected.map((e) => e.flow.amount),
    currency,
    ledger.rates,
  );
  const received = totals[totals.length - 1];
  const previous = totals[totals.length - 2];
  const projected = received.minor + expectedSum.minor;
  const diff = projected - previous.minor;
  const lastName = fmtMonthName(lastMonth, lang, "long");

  const bars = months.map((m, i) => ({
    month: m,
    label: fmtMonthName(m, lang),
    received: totals[i].minor,
    expected: m === thisMonth ? expectedSum.minor : 0,
  }));
  const summary = months.map((m, i) => `${fmtMonthName(m, lang, "long")}: ${formatMoney(totals[i], lang)}`).join(", ");

  const nameOf = (f: Flow) => label(f.label);
  const entryName = (r: IncomeEntry) => {
    const src = sources.find((f) => f.id === r.sourceId);
    return src ? nameOf(src) : r.label ? label(r.label) : t("income.oneOff");
  };

  // Received payments grouped by month, newest first.
  const groups = useMemo(() => {
    const out: { month: string; items: IncomeEntry[] }[] = [];
    for (const r of ledger.received) {
      const last = out.at(-1);
      if (last?.month === monthOf(r.date)) last.items.push(r);
      else out.push({ month: monthOf(r.date), items: [r] });
    }
    return out;
  }, [ledger.received]);
  const visible = showAll ? groups : groups.slice(0, 2);

  function log(flow: Flow, minor: number) {
    const entry: IncomeEntry = {
      id: newId(),
      sourceId: flow.id,
      date: ledger.today,
      amount: money(minor, flow.amount.currency),
    };
    const msg = t("income.saved", { name: nameOf(flow), amount: formatMoney(entry.amount, lang) });
    update((l) => saveEntry(l, entry), msg);
    setEditing(null);
    setFresh(entry.id);
    setAnnounce(msg);
  }

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header>
        <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("income.title")}</h1>
        <p className="mt-0.5 text-sm font-semibold text-text-2">{t("income.count", { count: sources.length })}</p>
      </header>
      <SampleNote />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div className="mt-5 grid gap-4 xl:grid-flow-dense xl:grid-cols-[minmax(0,1fr)_23rem] xl:items-start xl:gap-x-6">
        {/* This month, and how it compares */}
        <section aria-labelledby="month-title" className={`${card} min-w-0 p-5 sm:p-6 xl:col-start-1`}>
          <h2 id="month-title" className="text-sm font-semibold text-text-2">
            {t("income.receivedIn", { month: fmtMonthName(thisMonth, lang, "long") })}
          </h2>
          <p className="num mt-1.5 text-[clamp(2rem,9vw,3rem)] font-bold leading-none tracking-[-0.04em]">{formatMoney(received, lang)}</p>
          <p className="num mt-2.5 text-sm text-text-2">
            {expected.length === 0
              ? t("income.allIn")
              : expected.length === 1
                ? t("income.expectedOne", {
                    amount: formatMoney(convert(expected[0].flow.amount, currency, ledger.rates), lang),
                    date: fmtDay(expected[0].date, lang, { weekday: "short", day: "numeric", month: "short" }),
                  })
                : t("income.expectedMany", { amount: formatMoney(expectedSum, lang) })}
          </p>
          <p className={`num mt-1 text-sm font-bold ${diff > 0 ? "text-lime-ink" : "text-text"}`}>
            {diff === 0
              ? t("income.vsSame", { month: lastName })
              : t(diff > 0 ? "income.vsMore" : "income.vsLess", {
                  amount: formatMoney(money(Math.abs(diff), currency), lang),
                  month: lastName,
                })}
          </p>
          <div className="mt-5">
            <MonthBars data={bars} currency={currency} lang={lang} ariaLabel={t("income.chartLabel", { summary })} />
          </div>
          {expectedSum.minor > 0 && (
            <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-text-2">
              <span className="inline-block h-3 w-4 rounded-[3px] border-[1.5px] border-dashed border-lime-ink" aria-hidden />
              {t("income.expectedBar")}
            </p>
          )}
        </section>

        {/* Sources: where to log a payment */}
        <section aria-labelledby="sources-title" className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 id="sources-title" className="text-base font-bold tracking-tight">
              {t("income.sources")}
            </h2>
            <AddButton label={t("income.addSource")} onClick={() => onEdit({ type: "source" })} />
          </div>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {sources.map((f) => {
              const next = expected.find((e) => e.flow.id === f.id);
              const arrived = ledger.received.find((r) => r.sourceId === f.id && monthOf(r.date) === thisMonth);
              const day = f.recurrence.kind === "monthly" ? f.recurrence.dayOfMonth : null;
              return (
                <li key={f.id} className={`${card} p-4`}>
                  <div className="flex items-center gap-3.5">
                    <IconDot icon={f.icon} hue={f.hue} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{nameOf(f)}</div>
                      <div className="num text-xs text-text-2">
                        {day ? t("income.monthly", { amount: formatMoney(f.amount, lang), day }) : formatMoney(f.amount, lang)}
                      </div>
                    </div>
                    <EditButton label={t("edit.editItem", { name: nameOf(f) })} onClick={() => onEdit({ type: "source", flow: f })} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className={`flex items-center gap-1 text-xs font-bold ${arrived ? "text-lime-ink" : "text-text-2"}`}>
                      {arrived ? (
                        <>
                          <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                          {t("income.arrivedOn", { date: fmtDay(arrived.date, lang) })}
                        </>
                      ) : next ? (
                        t("income.expectedOn", { date: fmtDay(next.date, lang, { weekday: "short", day: "numeric", month: "short" }) })
                      ) : null}
                    </span>
                    {editing !== f.id && (
                      <button
                        type="button"
                        onClick={() => setEditing(f.id)}
                        aria-label={t("income.logName", { name: nameOf(f) })}
                        className={`h-9 rounded-full px-4 text-xs font-bold ${next && !arrived ? "bg-lime text-on-lime" : "bg-surface-2 hover:bg-surface-3"} ${press}`}
                      >
                        {t("income.log")}
                      </button>
                    )}
                  </div>
                  {editing === f.id && (
                    <AmountForm
                      label={t("income.formLabel", { name: nameOf(f) })}
                      current={f.amount}
                      quickLabel={t("income.asExpected", { amount: formatMoney(f.amount, lang) })}
                      onSave={(m) => log(f, m)}
                      onCancel={() => setEditing(null)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* What actually arrived */}
        <section aria-labelledby="received-title" className="min-w-0 xl:col-start-1">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 id="received-title" className="text-base font-bold tracking-tight">
              {t("income.received")}
            </h2>
            <AddButton label={t("income.logOther")} onClick={() => onEdit({ type: "entry" })} />
          </div>
          {groups.length === 0 && <p className={`${card} mt-3 p-5 text-sm text-text-2`}>{t("income.noneYet")}</p>}
          {visible.map((g) => (
            <div key={g.month} className="mt-3">
              <h3 className="flex items-baseline justify-between px-1 text-xs font-bold text-text-2">
                <span>{fmtMonth(g.month, lang, "long").replace(/^./, (c) => c.toUpperCase())}</span>
                <span className="num">
                  {formatMoney(
                    sum(
                      g.items.map((r) => r.amount),
                      currency,
                      ledger.rates,
                    ),
                    lang,
                  )}
                </span>
              </h3>
              <ul className={`${card} mt-2 divide-y divide-line overflow-hidden`}>
                <AnimatePresence initial={false}>
                  {g.items.map((r) => {
                    const src = sources.find((f) => f.id === r.sourceId);
                    return (
                      <motion.li
                        key={r.id}
                        id={`rcv-${r.id}`}
                        tabIndex={fresh === r.id ? -1 : undefined}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`outline-none ${fresh === r.id ? "bg-surface-2" : ""}`}
                      >
                        <button
                          type="button"
                          onClick={() => onEdit({ type: "entry", entry: r })}
                          aria-label={`${t("edit.editItem", { name: entryName(r) })}, ${formatMoney(r.amount, lang)}, ${fmtDay(r.date, lang, { day: "numeric", month: "long" })}`}
                          className="flex w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-surface-2"
                        >
                          <IconDot icon={src?.icon ?? "circle-dollar-sign"} hue={src?.hue ?? "sky"} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-bold">{entryName(r)}</div>
                            <div className="text-xs text-text-2">
                              <time dateTime={r.date}>{fmtDay(r.date, lang, { weekday: "short", day: "numeric", month: "short" })}</time>
                            </div>
                          </div>
                          <div className="num shrink-0 text-sm font-bold">{formatMoney(r.amount, lang, { signed: true })}</div>
                          <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden />
                        </button>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </div>
          ))}
          {groups.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className={`mt-3 flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold shadow-card hover:bg-surface-2 ${press}`}
            >
              {showAll ? t("income.showLess") : t("income.showEarlier")}
              <ChevronDown className={`size-4 transition-transform ${showAll ? "rotate-180" : ""}`} aria-hidden />
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function Empty({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-6 text-center">
      <div>
        <span className="hue-lime icon-dot mx-auto grid size-16 place-items-center rounded-full" aria-hidden>
          <Wallet className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{t("income.emptyTitle")}</h1>
        <p className="mt-2 text-sm text-text-2">{t("income.emptyBody")}</p>
        <button
          type="button"
          onClick={onAdd}
          className={`mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
        >
          {t("income.emptyCta")}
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
        <div className="h-96 animate-pulse rounded-card bg-surface" />
        <div className="h-80 animate-pulse rounded-card bg-surface" />
      </div>
    </div>
  );
}
