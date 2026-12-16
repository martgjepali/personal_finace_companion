"use client";

import { useEffect, useRef, useState } from "react";
import { useLabel, useLedger } from "@/components/ledger-store";
import { AddButton, EditButton, SampleNote } from "@/components/sample-note";
import { FlowEditor } from "@/components/editor/editors";
import { saveFlow, setPaused } from "@/lib/edit";
import { markReviewed } from "@/lib/trophies";
import { useTranslation } from "react-i18next";
import { Check, ExternalLink, Pause, Pencil, Play, Repeat } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { IconDot } from "@/components/map/icon-dot";
import { fmtDay } from "@/components/map/format";
import { iconFor, SUBSCRIPTION_ICONS } from "@/lib/icons";
import type { Flow, Ledger } from "@/lib/ledger";
import { formatMoney, sum } from "@/lib/money";
import { activeSubscriptions, monthlyCost, pausedSubscriptions, renewal, safeCancelUrl, yearlyCost } from "@/lib/subscriptions";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

export function SubscriptionsView() {
  const { ledger } = useLedger();
  const [editor, setEditor] = useState<{ flow?: Flow } | null>(null);
  if (!ledger) return <Skeleton />;
  const empty = !ledger.flows.some((f) => f.kind === "subscription");
  return (
    <>
      {empty ? <Empty onAdd={() => setEditor({})} /> : <Subscriptions ledger={ledger} onEdit={(flow) => setEditor({ flow })} />}
      {editor && <FlowEditor kind="subscription" flow={editor.flow} onClose={() => setEditor(null)} />}
    </>
  );
}

function Subscriptions({ ledger, onEdit }: { ledger: Ledger; onEdit: (f?: Flow) => void }) {
  const { t } = useTranslation();
  const { lang, currency } = usePrefs();
  const { update } = useLedger();
  const label = useLabel();
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  const active = activeSubscriptions(ledger)
    .map((f) => ({ flow: f, renews: renewal(f, ledger.today) }))
    .sort((a, b) => (a.renews?.days ?? 1e9) - (b.renews?.days ?? 1e9));
  const paused = pausedSubscriptions(ledger);
  const perMonth = sum(
    active.map((a) => monthlyCost(a.flow, currency, ledger)),
    currency,
    ledger.rates,
  );
  const perYear = sum(
    active.map((a) => yearlyCost(a.flow, currency, ledger)),
    currency,
    ledger.rates,
  );
  const soonest = active.find((a) => a.renews);
  const done = active.filter((a) => reviewed.has(a.flow.id)).length;

  const name = (f: Flow) => label(f.label);
  const when = (days: number) => (days === 0 ? t("subs.today") : days === 1 ? t("subs.tomorrow") : t("subs.inDays", { count: days }));

  function toggleReview(f: Flow) {
    const next = new Set(reviewed);
    if (next.has(f.id)) next.delete(f.id);
    else next.add(f.id);
    setReviewed(next);
    // Every active subscription checked in one go: note the day (this is what Renewal Radar looks for).
    if (!reviewed.has(f.id) && active.every((a) => next.has(a.flow.id))) update(markReviewed);
  }

  function setIcon(f: Flow, icon: string) {
    update((l) => saveFlow(l, { ...f, icon }));
    setAnnounce(t("subs.iconChanged", { name: name(f) }));
  }

  function pause(f: Flow, on: boolean) {
    const msg = t(on ? "subs.pausedMsg" : "subs.resumedMsg", { name: name(f) });
    update((l) => setPaused(l, f.id, on), msg, { undo: true });
    setAnnounce(msg);
  }

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("subs.title")}</h1>
          <p className="mt-0.5 text-sm font-semibold text-text-2">{t("subs.count", { count: active.length })}</p>
        </div>
        <AddButton label={t("subs.add")} onClick={() => onEdit()} primary />
      </header>
      <SampleNote />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        {/* Totals */}
        <section aria-labelledby="totals-title" className={`${card} p-5 sm:p-6`}>
          <h2 id="totals-title" className="sr-only">
            {t("subs.title")}
          </h2>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-sm font-semibold text-text-2">{t("subs.perMonth")}</dt>
              <dd className="num mt-1.5 text-[clamp(1.6rem,7.5vw,2.75rem)] font-bold leading-none tracking-[-0.04em]">
                {formatMoney(perMonth, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-text-2">{t("subs.perYear")}</dt>
              <dd className="num mt-1.5 text-[clamp(1.6rem,7.5vw,2.75rem)] font-bold leading-none tracking-[-0.04em] text-text-2">
                {formatMoney(perYear, lang)}
              </dd>
            </div>
          </dl>
          {soonest?.renews && (
            <p className="mt-4 text-sm text-text-2">
              {t("subs.next", { name: name(soonest.flow), when: when(soonest.renews.days).toLowerCase() })}
            </p>
          )}
        </section>

        {/* Renewal check: go through each one */}
        <section aria-labelledby="review-title" className={`${card} flex flex-col justify-center p-5`}>
          <h2 id="review-title" className="text-sm font-bold">
            {t("subs.reviewTitle")}
          </h2>
          <p className="mt-1 text-sm text-text-2">
            {done === active.length && active.length > 0 ? t("subs.allReviewed") : t("subs.reviewHint")}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <span
              className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={active.length}
              aria-valuenow={done}
              aria-label={t("subs.reviewProgress", { done, total: active.length })}
            >
              <span
                className="block h-full rounded-full bg-lime transition-[width] duration-300 ease-out"
                style={{ width: `${active.length ? (done / active.length) * 100 : 0}%` }}
              />
            </span>
            <span className="num shrink-0 text-xs font-bold text-text-2" aria-hidden>
              {t("subs.reviewProgress", { done, total: active.length })}
            </span>
          </div>
        </section>
      </div>

      {/* One card per subscription, soonest renewal first */}
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {active.map(({ flow: f, renews }) => {
          const url = safeCancelUrl(f.cancelUrl);
          const isReviewed = reviewed.has(f.id);
          const kind = f.recurrence.kind;
          return (
            <li key={f.id} className={`${card} flex flex-col p-4`}>
              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  id={`icon-${f.id}`}
                  onClick={() => setPicking(picking === f.id ? null : f.id)}
                  aria-expanded={picking === f.id}
                  aria-controls={`picker-${f.id}`}
                  aria-label={t("subs.icon", { name: name(f) })}
                  className={`group relative shrink-0 rounded-full ${press}`}
                >
                  <IconDot icon={f.icon} hue={f.hue} />
                  <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-surface-3 text-text-2 shadow-card group-hover:text-text">
                    <Pencil className="size-2.5" strokeWidth={2.5} aria-hidden />
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{name(f)}</div>
                  {/* The cycle tag sits under the name so long names keep their room in a three-column grid. */}
                  <div className="num mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-2">
                    <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-bold">
                      {t(`subs.cycle.${kind}`)}
                    </span>
                    <span>
                      {kind === "yearly"
                        ? t("subs.aMonth", { amount: formatMoney(monthlyCost(f, currency, ledger), lang) })
                        : t("subs.aYear", { amount: formatMoney(yearlyCost(f, currency, ledger), lang) })}
                    </span>
                  </div>
                </div>
                <span className="num shrink-0 pt-1.5 text-base font-bold">{formatMoney(f.amount, lang)}</span>
                <span className="-mr-1.5">
                  <EditButton label={t("edit.editItem", { name: name(f) })} onClick={() => onEdit(f)} />
                </span>
              </div>

              {picking === f.id && (
                <IconPicker flow={f} name={name(f)} onPick={(icon) => setIcon(f, icon)} onClose={() => setPicking(null)} />
              )}

              {renews && (
                <div className="mt-4">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className={`font-bold ${renews.days <= 3 ? "text-text" : "text-text-2"}`}>{when(renews.days)}</span>
                    <time dateTime={renews.next} className="text-text-2">
                      {fmtDay(renews.next, lang, { weekday: "short", day: "numeric", month: "short" })}
                    </time>
                  </div>
                  <span
                    className={`hue-${f.hue} mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2`}
                    role="img"
                    aria-label={t("subs.cycleUsed", { pct: Math.round(renews.elapsed * 100) })}
                  >
                    <span className="block h-full rounded-full bg-[var(--h)]" style={{ width: `${Math.max(4, renews.elapsed * 100)}%` }} />
                  </span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("subs.cancelName", { name: name(f) })}
                    className={`flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3.5 text-xs font-bold hover:bg-surface-3 ${press}`}
                  >
                    {t("subs.cancel")}
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : (
                  <span className="text-xs text-text-3">{t("subs.noCancel")}</span>
                )}
                <button
                  type="button"
                  onClick={() => pause(f, true)}
                  aria-label={t("subs.pauseName", { name: name(f) })}
                  title={t("subs.pause")}
                  className={`ml-auto grid size-9 place-items-center rounded-full text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
                >
                  <Pause className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => toggleReview(f)}
                  aria-pressed={isReviewed}
                  aria-label={isReviewed ? t("subs.unreviewName", { name: name(f) }) : t("subs.reviewName", { name: name(f) })}
                  className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold ${
                    isReviewed ? "text-lime-ink hover:bg-surface-2" : "bg-surface-2 hover:bg-surface-3"
                  } ${press}`}
                >
                  {isReviewed && <Check className="size-3.5" strokeWidth={2.6} aria-hidden />}
                  {isReviewed ? t("subs.reviewed") : t("subs.review")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {paused.length > 0 && (
        <section aria-labelledby="paused-title" className="mt-6">
          <h2 id="paused-title" className="px-1 text-base font-bold tracking-tight">
            {t("subs.paused")}
          </h2>
          <p className="mt-0.5 px-1 text-xs text-text-2">{t("subs.pausedNote")}</p>
          <ul className={`${card} mt-3 divide-y divide-line overflow-hidden`}>
            {paused.map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-2.5 pl-4 pr-2">
                <span className="opacity-60">
                  <IconDot icon={f.icon} hue="neutral" size="sm" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-text-2">{name(f)}</span>
                <span className="num shrink-0 text-xs font-semibold text-text-2">{formatMoney(f.amount, lang)}</span>
                <button
                  type="button"
                  onClick={() => pause(f, false)}
                  aria-label={t("subs.resumeName", { name: name(f) })}
                  className={`flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface-2 px-3 text-xs font-bold hover:bg-surface-3 ${press}`}
                >
                  <Play className="size-3.5" aria-hidden /> {t("subs.resume")}
                </button>
                <EditButton label={t("edit.editItem", { name: name(f) })} onClick={() => onEdit(f)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Brand-neutral icon choice, as a radio group: arrows move, Escape closes and returns focus. */
function IconPicker({ flow, name, onPick, onClose }: { flow: Flow; name: string; onPick: (icon: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, SUBSCRIPTION_ICONS.indexOf(flow.icon as (typeof SUBSCRIPTION_ICONS)[number]));

  useEffect(() => {
    refs.current[current]?.focus();
    // Focus the selected icon only when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close() {
    onClose();
    document.getElementById(`icon-${flow.id}`)?.focus();
  }

  function onKey(e: React.KeyboardEvent) {
    const n = SUBSCRIPTION_ICONS.length;
    const step = { ArrowRight: 1, ArrowDown: 8, ArrowLeft: -1, ArrowUp: -8 }[e.key];
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (step) {
      e.preventDefault();
      const i = (current + step + n) % n;
      onPick(SUBSCRIPTION_ICONS[i]);
      refs.current[i]?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      close();
    }
  }

  return (
    <div
      id={`picker-${flow.id}`}
      role="radiogroup"
      aria-label={t("subs.iconFor", { name })}
      onKeyDown={onKey}
      className={`hue-${flow.hue} mt-3 grid grid-cols-8 gap-1 rounded-2xl bg-surface-2 p-1.5`}
    >
      {SUBSCRIPTION_ICONS.map((key, i) => {
        const Icon = iconFor(key);
        const on = key === flow.icon;
        return (
          <button
            key={key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            aria-label={t(`subs.iconNames.${key}`)}
            onClick={() => {
              onPick(key);
              close();
            }}
            className={`grid aspect-square min-h-9 place-items-center rounded-xl transition-colors duration-150 ${
              on ? "icon-dot" : "text-text-2 hover:bg-surface-3 hover:text-text"
            }`}
          >
            <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

function Empty({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-6 text-center">
      <div>
        <span className="hue-apricot icon-dot mx-auto grid size-16 place-items-center rounded-full" aria-hidden>
          <Repeat className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{t("subs.emptyTitle")}</h1>
        <p className="mt-2 text-sm text-text-2">{t("subs.emptyBody")}</p>
        <button
          type="button"
          onClick={onAdd}
          className={`mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
        >
          {t("subs.emptyCta")}
        </button>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8" aria-busy="true">
      <div className="h-7 w-40 animate-pulse rounded-full bg-surface" />
      <div className="mt-6 h-36 animate-pulse rounded-card bg-surface" />
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-44 animate-pulse rounded-card bg-surface" />
        ))}
      </div>
    </div>
  );
}
