"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight, RotateCcw, Receipt } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { IconDot } from "@/components/map/icon-dot";
import { fmtDay, fmtMonthName } from "@/components/map/format";
import { useLabel, useLedger } from "@/components/ledger-store";
import { AddButton, EditButton, SampleNote } from "@/components/sample-note";
import { FlowEditor } from "@/components/editor/editors";
import { markPaid, markUnpaid } from "@/lib/edit";
import { breakdown, categoryOf, CATEGORIES, monthBounds, monthItems, type Category, type MonthItem } from "@/lib/expenses";
import { monthOf, type Flow, type Ledger } from "@/lib/ledger";
import { convert, formatMoney, money, sum } from "@/lib/money";
import { daysBetween, occurrences } from "@/lib/recurrence";
import { Donut } from "./donut";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

type Editor = { flow?: Flow } | null;

export function ExpensesView() {
  const { ledger } = useLedger();
  const [editor, setEditor] = useState<Editor>(null);
  if (!ledger) return <Skeleton />;
  const empty = !ledger.flows.some((f) => f.kind === "expense" || f.kind === "subscription");
  return (
    <>
      {empty ? <Empty onAdd={() => setEditor({})} /> : <Expenses ledger={ledger} onEdit={(flow) => setEditor({ flow })} />}
      {editor && <FlowEditor kind="expense" flow={editor.flow} onClose={() => setEditor(null)} />}
    </>
  );
}

function Expenses({ ledger, onEdit }: { ledger: Ledger; onEdit: (f?: Flow) => void }) {
  const { t } = useTranslation();
  const { lang, currency } = usePrefs();
  const { update } = useLedger();
  const label = useLabel();
  const [pickedFilter, setFilter] = useState<Category | null>(null);
  const [showPaid, setShowPaid] = useState(false);
  const [announce, setAnnounce] = useState("");

  const month = monthOf(ledger.today);
  const monthName = fmtMonthName(month, lang, "long");
  const slices = breakdown(ledger, month, currency);
  // A filter whose category no longer has anything (after a delete) falls away.
  const filter = pickedFilter && slices.some((s) => s.category === pickedFilter) ? pickedFilter : null;
  const plannedTotal = sum(
    slices.map((s) => s.total),
    currency,
    ledger.rates,
  );
  const items = monthItems(ledger, month);
  const shown = filter && filter !== "subscriptions" ? items.filter((i) => categoryOf(i.flow) === filter) : items;
  const attention = shown.filter((i) => i.status === "overdue");
  const toPay = shown.filter((i) => i.status === "due");
  const done = shown.filter((i) => i.status === "paid");

  const billsPaid = sum(
    items.filter((i) => i.status === "paid").map((i) => i.amount),
    currency,
    ledger.rates,
  );
  const billsLeft = sum(
    items.filter((i) => i.status !== "paid").map((i) => i.amount),
    currency,
    ledger.rates,
  );

  const name = (f: Flow) => label(f.label);
  const catName = (c: Category) => t(`expenses.cat.${c}`);

  function mark(item: MonthItem, on: boolean) {
    const msg = t(on ? "expenses.marked" : "expenses.unmarked", { name: name(item.flow) });
    update((l) => (on ? markPaid(l, item.flow.id, item.date) : markUnpaid(l, item.flow.id, item.date)), msg);
    setAnnounce(msg);
  }

  // Day-to-day budgets and subscriptions: counted in the ring, listed in their own cards.
  const { start, end } = monthBounds(month);
  const budgets = ledger.flows.filter((f) => f.kind === "expense" && f.budget);
  const subs = ledger.flows.filter((f) => f.kind === "subscription" && occurrences(f.recurrence, start, end).length > 0);
  const subsTotal = slices.find((s) => s.category === "subscriptions")?.total ?? money(0, currency);

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("expenses.title")}</h1>
          <p className="mt-0.5 text-sm font-semibold text-text-2">{t("expenses.count", { count: items.length })}</p>
        </div>
        <AddButton label={t("expenses.add")} onClick={() => onEdit()} primary />
      </header>
      <SampleNote />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div className="mt-5 grid gap-4 xl:grid-flow-dense xl:grid-cols-[minmax(0,1fr)_23rem] xl:items-start xl:gap-x-6">
        {/* The month, by category */}
        <section aria-labelledby="month-title" className={`${card} min-w-0 p-5 sm:p-6 xl:col-start-1`}>
          <h2 id="month-title" className="text-sm font-semibold text-text-2">
            {t("expenses.planned", { month: monthName })}
          </h2>
          <p className="num mt-1.5 text-[clamp(2rem,9vw,3rem)] font-bold leading-none tracking-[-0.04em]">
            {formatMoney(plannedTotal, lang)}
          </p>
          <p className="num mt-2.5 text-sm text-text-2">
            {t("expenses.paidLine", { paid: formatMoney(billsPaid, lang), left: formatMoney(billsLeft, lang) })}
          </p>

          <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
            <Donut
              slices={slices.map((s) => ({ key: s.category, value: s.total.minor, hue: CATEGORIES[s.category].hue }))}
              active={filter}
              center={formatMoney(filter ? slices.find((s) => s.category === filter)!.total : plannedTotal, lang, { compact: true })}
              caption={filter ? catName(filter) : t("expenses.caption")}
            />
            <ul className="grid w-full min-w-0 flex-1 gap-1" aria-label={t("expenses.planned", { month: monthName })}>
              {slices.map((s) => {
                const pct = plannedTotal.minor > 0 ? Math.round((s.total.minor / plannedTotal.minor) * 100) : 0;
                const on = filter === s.category;
                return (
                  <li key={s.category}>
                    <button
                      type="button"
                      onClick={() => setFilter(on ? null : s.category)}
                      aria-pressed={on}
                      aria-label={`${t("expenses.showOnly", { name: catName(s.category) })}: ${formatMoney(s.total, lang)}, ${pct}%`}
                      className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors duration-150 ${
                        on ? "bg-surface-2" : "hover:bg-surface-2"
                      } ${filter && !on ? "opacity-60" : ""}`}
                    >
                      <IconDot icon={CATEGORIES[s.category].icon} hue={CATEGORIES[s.category].hue} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">{catName(s.category)}</span>
                      <span className="num shrink-0 text-xs font-semibold text-text-2">{pct}%</span>
                      <span className="num w-[6.5rem] shrink-0 text-right text-sm font-bold">{formatMoney(s.total, lang)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Budgets and subscriptions, counted in the ring above */}
        <div className="grid gap-4 sm:grid-cols-2 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:grid-cols-1">
          {budgets.length > 0 && (
            <section aria-labelledby="budgets-title" className={`${card} p-4`}>
              <h2 id="budgets-title" className="px-1 text-sm font-bold">
                {t("expenses.budgets")}
              </h2>
              <ul className="mt-2.5 grid gap-2">
                {budgets.map((f) => {
                  const n = occurrences(f.recurrence, start, end).length;
                  const each = convert(f.amount, currency, ledger.rates);
                  return (
                    <li key={f.id} className="flex items-center gap-3 pl-1">
                      <IconDot icon={f.icon} hue={CATEGORIES[categoryOf(f)].hue} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{name(f)}</div>
                        <div className="num text-xs text-text-2">
                          {t("expenses.budgetLine", {
                            each: formatMoney(each, lang),
                            total: formatMoney(money(each.minor * n, currency), lang),
                          })}
                        </div>
                      </div>
                      <EditButton label={t("edit.editItem", { name: name(f) })} onClick={() => onEdit(f)} />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {subs.length > 0 && (
            <Link
              href="/subscriptions"
              className={`${card} hue-apricot flex items-center gap-3 p-4 hover:bg-surface-2 ${press}`}
              aria-label={`${t("expenses.subsLink")}: ${t("expenses.subs", { count: subs.length })}, ${formatMoney(subsTotal, lang)}`}
            >
              <IconDot icon="repeat" hue="apricot" size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">{t("expenses.subs", { count: subs.length })}</div>
                <div className="num text-xs text-text-2">{formatMoney(subsTotal, lang)}</div>
              </div>
              <ChevronRight className="size-5 shrink-0 text-text-2" aria-hidden />
            </Link>
          )}
          {/* Phones have no rail entry for Import; desktop reaches it from the sidebar. */}
          <Link href="/import" className={`${card} flex items-center gap-3 p-4 hover:bg-surface-2 lg:hidden ${press}`}>
            <IconDot icon="fileUp" hue="peri" size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">{t("expenses.importLink")}</div>
              <div className="text-xs text-text-2">{t("expenses.importHint")}</div>
            </div>
            <ChevronRight className="size-5 shrink-0 text-text-2" aria-hidden />
          </Link>
        </div>

        {/* This month's bills */}
        <section aria-label={t("expenses.title")} className="min-w-0 xl:col-start-1">
          {filter === "subscriptions" ? (
            <p className={`${card} p-5 text-sm text-text-2`}>{t("expenses.noneInCat")}</p>
          ) : (
            <>
              {attention.length > 0 && (
                <Group title={t("expenses.attention")} items={attention} ledger={ledger} onMark={mark} onEdit={onEdit} />
              )}
              {toPay.length > 0 ? (
                <Group title={t("expenses.toPay")} items={toPay} ledger={ledger} onMark={mark} onEdit={onEdit} />
              ) : (
                attention.length === 0 && (
                  <p className={`${card} p-5 text-sm font-semibold text-text-2`}>
                    {shown.length === 0 ? t("expenses.noneInCat") : t("expenses.nothingLeft")}
                  </p>
                )
              )}
              {done.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowPaid((v) => !v)}
                    aria-expanded={showPaid}
                    className={`mt-4 flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-bold shadow-card hover:bg-surface-2 ${press}`}
                  >
                    {showPaid ? t("expenses.hidePaid") : t("expenses.showPaid", { count: done.length })}
                    <ChevronDown className={`size-4 transition-transform ${showPaid ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {showPaid && <Group title={t("expenses.paid")} items={done} ledger={ledger} onMark={mark} onEdit={onEdit} />}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Group({
  title,
  items,
  ledger,
  onMark,
  onEdit,
}: {
  title: string;
  items: MonthItem[];
  ledger: Ledger;
  onMark: (i: MonthItem, on: boolean) => void;
  onEdit: (f: Flow) => void;
}) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const label = useLabel();
  return (
    <div className="mt-4 first:mt-0">
      <h2 className="px-1 text-base font-bold tracking-tight">{title}</h2>
      <ul className={`${card} mt-3 divide-y divide-line overflow-hidden`}>
        {items.map((i) => {
          const late = i.status === "overdue" ? daysBetween(i.date, ledger.today) : 0;
          const date = fmtDay(i.date, lang, { weekday: "short", day: "numeric", month: "short" });
          return (
            <li key={i.key} className="flex items-center gap-3 py-3 pl-4 pr-2">
              <IconDot icon={i.flow.icon} hue={i.status === "overdue" ? "coral" : CATEGORIES[categoryOf(i.flow)].hue} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold">{label(i.flow.label)}</span>
                  <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-bold text-text-2">
                    {t(`expenses.freq.${i.flow.recurrence.kind}`)}
                  </span>
                </div>
                <div className={`text-xs ${i.status === "overdue" ? "font-bold text-coral" : "text-text-2"}`}>
                  {i.status === "overdue"
                    ? `${t("upcoming.overdue")} · ${t("upcoming.overdueDays", { count: late })}`
                    : i.status === "paid"
                      ? t("expenses.paidDue", { date })
                      : t("expenses.due", { date })}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className={`num text-sm font-bold ${i.status === "paid" ? "text-text-2" : ""}`}>{formatMoney(i.amount, lang)}</span>
                {i.status === "paid" ? (
                  i.flow.paid?.some((p) => p.date === i.date) ? (
                    <button
                      type="button"
                      onClick={() => onMark(i, false)}
                      aria-label={`${t("expenses.notPaid")}: ${label(i.flow.label)}`}
                      className={`flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-bold text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
                    >
                      <RotateCcw className="size-3.5" aria-hidden /> {t("expenses.notPaid")}
                    </button>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-bold text-lime-ink">
                      <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> {t("expenses.paid")}
                    </span>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => onMark(i, true)}
                    aria-label={`${t("upcoming.markPaid")}: ${label(i.flow.label)}`}
                    className={`h-8 rounded-full px-3 text-xs font-bold ${
                      i.status === "overdue" ? "bg-lime text-on-lime" : "bg-surface-2 hover:bg-surface-3"
                    } ${press}`}
                  >
                    {t("upcoming.markPaid")}
                  </button>
                )}
              </div>
              <EditButton label={t("edit.editItem", { name: label(i.flow.label) })} onClick={() => onEdit(i.flow)} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Empty({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-6 text-center">
      <div>
        <span className="hue-peri icon-dot mx-auto grid size-16 place-items-center rounded-full" aria-hidden>
          <Receipt className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{t("expenses.emptyTitle")}</h1>
        <p className="mt-2 text-sm text-text-2">{t("expenses.emptyBody")}</p>
        <button
          type="button"
          onClick={onAdd}
          className={`mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
        >
          {t("expenses.emptyCta")}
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
        <div className="h-60 animate-pulse rounded-card bg-surface" />
      </div>
    </div>
  );
}
