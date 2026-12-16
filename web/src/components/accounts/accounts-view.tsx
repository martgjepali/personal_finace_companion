"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, History, Wallet } from "lucide-react";
import { useLabel, useLedger } from "@/components/ledger-store";
import { AddButton, EditButton, SampleNote } from "@/components/sample-note";
import { AccountEditor, CheckInEditor } from "@/components/editor/editors";
import { addCheckIn } from "@/lib/edit";
import { usePrefs } from "@/components/providers";
import { IconDot } from "@/components/map/icon-dot";
import { AmountForm } from "@/components/amount-form";
import { fmtDay } from "@/components/map/format";
import { checkIns, staleAccounts, type Account, type Ledger } from "@/lib/ledger";
import { formatMoney, localeTag, sum } from "@/lib/money";
import { daysBetween } from "@/lib/recurrence";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

type Editor = { type: "account"; account?: Account } | { type: "checkIn"; account: Account; date?: string } | null;

export function AccountsView() {
  const { ledger } = useLedger();
  const [editor, setEditor] = useState<Editor>(null);
  if (!ledger) return <Skeleton />;
  return (
    <>
      {ledger.accounts.length === 0 ? (
        <Empty onAdd={() => setEditor({ type: "account" })} />
      ) : (
        <Accounts ledger={ledger} onEdit={setEditor} />
      )}
      {editor?.type === "account" && <AccountEditor account={editor.account} onClose={() => setEditor(null)} />}
      {editor?.type === "checkIn" && <CheckInEditor account={editor.account} date={editor.date} onClose={() => setEditor(null)} />}
    </>
  );
}

function Accounts({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editor) => void }) {
  const { t } = useTranslation();
  const { lang, currency } = usePrefs();
  const { update } = useLedger();
  const label = useLabel();
  const [editing, setEditing] = useState<{ id: string; where: "prompt" | "list" } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null); // key of the check-in just saved
  const [announce, setAnnounce] = useState("");

  // After a save the form closes; hand focus to the new check-in so keyboard users land on what changed.
  useEffect(() => {
    if (fresh) document.getElementById(`ci-${fresh}`)?.focus();
  }, [fresh]);

  const name = (a: Account) => label(a.name);
  const total = sum(
    ledger.accounts.map((a) => a.balance),
    currency,
    ledger.rates,
  );
  const foreign = ledger.accounts.filter((a) => a.balance.currency !== currency);
  const rate = ledger.rates[0];
  const stale = staleAccounts(ledger);
  const log = useMemo(() => checkIns(ledger), [ledger]);
  const days = useMemo(() => {
    const groups: { date: string; items: typeof log }[] = [];
    for (const c of log) {
      const last = groups.at(-1);
      if (last?.date === c.date) last.items.push(c);
      else groups.push({ date: c.date, items: [c] });
    }
    return groups;
  }, [log]);

  function save(account: Account, minor: number) {
    const balance = { minor, currency: account.balance.currency };
    const msg = t("accounts.saved", { name: name(account), amount: formatMoney(balance, lang) });
    update((l) => addCheckIn(l, account.id, balance, ledger.today), msg);
    setEditing(null);
    setFresh(`${account.id}@${ledger.today}`);
    setAnnounce(msg);
  }

  const dayLabel = (d: string) => {
    const diff = daysBetween(d, ledger.today);
    if (diff === 0) return t("upcoming.today");
    if (diff === 1) return t("accounts.yesterday");
    return fmtDay(d, lang, { weekday: "short", day: "numeric", month: "short" });
  };
  const checkedLabel = (a: Account) => {
    const age = daysBetween(a.balanceDate, ledger.today);
    return age === 0 ? t("accounts.checkedToday") : age === 1 ? t("accounts.checkedYesterday") : t("accounts.checkedAgo", { count: age });
  };

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("accounts.title")}</h1>
          <p className="mt-0.5 text-sm font-semibold text-text-2">{t("accounts.count", { count: ledger.accounts.length })}</p>
        </div>
        <AddButton label={t("accounts.add")} onClick={() => onEdit({ type: "account" })} primary />
      </header>
      <SampleNote />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div className="mt-5 grid gap-4 xl:grid-flow-dense xl:grid-cols-[minmax(0,1fr)_23rem] xl:items-start xl:gap-x-6">
        {/* Total */}
        <section aria-labelledby="total-title" className={`${card} p-5 sm:p-6 xl:col-start-1`}>
          <h2 id="total-title" className="text-sm font-semibold text-text-2">
            {t("accounts.total")}
          </h2>
          <p className="num mt-1.5 text-[clamp(2rem,9vw,3rem)] font-bold leading-none tracking-[-0.04em]">{formatMoney(total, lang)}</p>
          {foreign.length > 0 && rate && (
            <p className="num mt-2.5 text-xs text-text-2">
              {t("accounts.counted", {
                amounts: foreign.map((a) => formatMoney(a.balance, lang)).join(" + "),
                rate: new Intl.NumberFormat(localeTag(lang), { minimumFractionDigits: 2 }).format(rate.rateMicros / 1_000_000),
              })}
            </p>
          )}
        </section>

        {/* Gentle prompts for balances that have gone quiet */}
        {stale.length > 0 && (
          <div className="grid gap-3 xl:col-start-1">
            {stale.map(({ account, age }) => (
              <section
                key={account.id}
                aria-labelledby={`stale-${account.id}`}
                className={`${card} hue-apricot p-4`}
                style={{ background: "color-mix(in oklab, var(--h) 12%, var(--surface))" }}
              >
                <div className="flex items-center gap-3.5">
                  <IconDot icon={account.icon} hue={account.hue} />
                  <div className="min-w-0 flex-1">
                    <h2 id={`stale-${account.id}`} className="text-sm font-bold leading-snug">
                      {t("accounts.prompt", { name: name(account), count: age })}
                    </h2>
                    <p className="mt-0.5 text-[0.8rem] leading-snug text-text-2">{t("accounts.promptBody")}</p>
                  </div>
                  {!(editing?.id === account.id && editing.where === "prompt") && (
                    <button
                      type="button"
                      onClick={() => setEditing({ id: account.id, where: "prompt" })}
                      aria-label={t("accounts.updateName", { name: name(account) })}
                      className={`shrink-0 rounded-full bg-lime px-4 py-2.5 text-xs font-bold text-on-lime ${press}`}
                    >
                      {t("accounts.update")}
                    </button>
                  )}
                </div>
                {editing?.id === account.id && editing.where === "prompt" && (
                  <AmountForm
                    label={t("accounts.formLabel", { name: name(account) })}
                    current={account.balance}
                    quickLabel={t("accounts.still", { amount: formatMoney(account.balance, lang) })}
                    onSave={(m) => save(account, m)}
                    onCancel={() => setEditing(null)}
                  />
                )}
              </section>
            ))}
          </div>
        )}

        {/* The log */}
        <section aria-labelledby="log-title" className="min-w-0 xl:col-start-1">
          <h2 id="log-title" className="px-1 text-base font-bold tracking-tight">
            {t("accounts.log")}
          </h2>
          <ol className="relative mt-3 pl-6">
            <span className="absolute bottom-2 left-[7px] top-2 w-0.5 rounded-full bg-surface-3" aria-hidden />
            {days.map((day) => (
              <li key={day.date} className="relative mb-4 last:mb-0">
                <span
                  className={`absolute -left-[22px] top-1 size-3 rounded-full border-2 ${day.date === ledger.today ? "border-lime bg-lime" : "border-surface-3 bg-bg"}`}
                  aria-hidden
                />
                <h3 className="text-xs font-bold text-text-2">
                  <time dateTime={day.date}>{dayLabel(day.date)}</time>
                </h3>
                <ul className="mt-2 grid gap-2">
                  <AnimatePresence initial={false}>
                    {day.items.map((c) => {
                      const key = `${c.account.id}@${c.date}`;
                      return (
                        <motion.li
                          key={key}
                          id={`ci-${key}`}
                          tabIndex={fresh === key ? -1 : undefined}
                          layout
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`${card} overflow-hidden ${fresh === key ? "outline-none ring-2 ring-lime-ink" : ""}`}
                        >
                          <button
                            type="button"
                            onClick={() => onEdit({ type: "checkIn", account: c.account, date: c.date })}
                            aria-label={`${t("edit.editItem", { name: name(c.account) })}, ${formatMoney(c.balance, lang)}, ${dayLabel(c.date)}`}
                            className="flex w-full items-center gap-3.5 p-3.5 text-left hover:bg-surface-2"
                          >
                            <IconDot icon={c.account.icon} hue={c.account.hue} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-bold">{name(c.account)}</div>
                              <div className="num text-xs text-text-2">
                                {c.change === null
                                  ? t("accounts.first")
                                  : c.change.minor === 0
                                    ? t("accounts.same", { date: fmtDay(c.previousDate!, lang) })
                                    : t("accounts.since", {
                                        amount: formatMoney(c.change, lang, { signed: true }),
                                        date: fmtDay(c.previousDate!, lang),
                                      })}
                              </div>
                            </div>
                            <div className="num shrink-0 text-sm font-bold">{formatMoney(c.balance, lang)}</div>
                            <ChevronRight className="size-4 shrink-0 text-text-3" aria-hidden />
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </li>
            ))}
          </ol>
        </section>

        {/* Accounts: the place to update any balance */}
        <section aria-labelledby="yours-title" className="min-w-0 xl:col-start-2 xl:row-span-3 xl:row-start-1">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 id="yours-title" className="text-base font-bold tracking-tight">
              {t("accounts.yours")}
            </h2>
          </div>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {ledger.accounts.map((a) => {
              const age = daysBetween(a.balanceDate, ledger.today);
              const isStale = stale.some((s) => s.account.id === a.id);
              return (
                <li key={a.id} className={`${card} p-4`}>
                  <div className="flex items-center gap-3.5">
                    <IconDot icon={a.icon} hue={a.hue} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{name(a)}</div>
                      <div className={`text-xs font-semibold ${isStale ? "text-apricot" : "text-text-2"}`}>
                        {isStale ? t("accounts.timeForCheck", { count: age }) : checkedLabel(a)}
                      </div>
                    </div>
                    <div className="num shrink-0 text-base font-bold tracking-[-0.02em]">{formatMoney(a.balance, lang)}</div>
                    <span className="-mr-1.5">
                      <EditButton label={t("edit.editItem", { name: name(a) })} onClick={() => onEdit({ type: "account", account: a })} />
                    </span>
                  </div>
                  {editing?.id === a.id && editing.where === "list" ? (
                    <AmountForm
                      label={t("accounts.formLabel", { name: name(a) })}
                      current={a.balance}
                      quickLabel={t("accounts.still", { amount: formatMoney(a.balance, lang) })}
                      onSave={(m) => save(a, m)}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing({ id: a.id, where: "list" })}
                        aria-label={t("accounts.updateName", { name: name(a) })}
                        className={`h-9 rounded-full px-4 text-xs font-bold ${isStale ? "bg-lime text-on-lime" : "bg-surface-2 hover:bg-surface-3"} ${press}`}
                      >
                        {t("accounts.update")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit({ type: "checkIn", account: a })}
                        aria-label={t("accounts.pastName", { name: name(a) })}
                        className={`flex h-9 items-center gap-1 rounded-full px-3 text-xs font-bold text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
                      >
                        <History className="size-3.5" aria-hidden /> {t("accounts.past")}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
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
        <span className="hue-sky icon-dot mx-auto grid size-16 place-items-center rounded-full" aria-hidden>
          <Wallet className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{t("accounts.emptyTitle")}</h1>
        <p className="mt-2 text-sm text-text-2">{t("accounts.emptyBody")}</p>
        <button
          type="button"
          onClick={onAdd}
          className={`mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
        >
          {t("accounts.emptyCta")}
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
        <div className="h-40 animate-pulse rounded-card bg-surface" />
        <div className="h-80 animate-pulse rounded-card bg-surface" />
      </div>
    </div>
  );
}
