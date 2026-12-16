"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { ArrowRight, HeartHandshake, Pencil, Target } from "lucide-react";
import { useLedger } from "@/components/ledger-store";
import { SampleNote } from "@/components/sample-note";
import { usePrefs } from "@/components/providers";
import { GoalEditor } from "@/components/editor/editors";
import { fmtDay } from "@/components/map/format";
import { TIER_HUE, TrophyBadge } from "./badge";
import type { Ledger } from "@/lib/ledger";
import { formatMoney, money } from "@/lib/money";
import { progress, savingsTotal, TROPHIES, type Tier, type TrophyDef } from "@/lib/trophies";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const TIERS: Tier[] = ["bronze", "silver", "gold"];

/** Where to go to make progress on a locked trophy. */
const ROUTE: Record<string, string> = {
  firstMap: "/accounts",
  incomeLogged: "/income",
  onTimeHero: "/expenses",
  renewalRadar: "/subscriptions",
  debtSlayer25: "/debts",
  debtSlayer50: "/debts",
  debtSlayer100: "/debts",
  cleanBooks: "/accounts",
};

export function TrophyRoom() {
  const { ledger } = useLedger();
  const [goalOpen, setGoalOpen] = useState(false);
  if (!ledger) return <Skeleton />;
  return (
    <>
      <Room ledger={ledger} onGoal={() => setGoalOpen(true)} />
      {goalOpen && <GoalEditor onClose={() => setGoalOpen(false)} />}
    </>
  );
}

function Room({ ledger, onGoal }: { ledger: Ledger; onGoal: () => void }) {
  const { t } = useTranslation();
  const unlocked = TROPHIES.filter((d) => ledger.trophies.unlocked[d.code]);
  const done = unlocked.length;
  const total = TROPHIES.length;
  // Newest unlocks first, then locked trophies closest to done.
  const share = (d: TrophyDef) => {
    const p = progress(d, ledger);
    return p.needs ? -1 : p.value / p.target;
  };
  const ordered = [
    ...unlocked.sort((a, b) => (ledger.trophies.unlocked[b.code] < ledger.trophies.unlocked[a.code] ? -1 : 1)),
    ...TROPHIES.filter((d) => !ledger.trophies.unlocked[d.code]).sort((a, b) => share(b) - share(a)),
  ];
  const next = ordered.find((d) => !ledger.trophies.unlocked[d.code] && !progress(d, ledger).needs);

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pb-32 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      <header>
        <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("nav.trophies")}</h1>
        <p className="mt-0.5 text-sm font-semibold text-text-2">{t("trophy.count", { unlocked: done, total })}</p>
      </header>
      <SampleNote />

      <section
        aria-labelledby="trophy-summary"
        className={`${card} mt-5 grid grid-cols-1 gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6`}
      >
        <div className="min-w-0">
          <h2 id="trophy-summary" className="text-sm font-semibold text-text-2">
            {t("trophy.summary")}
          </h2>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="num text-[2.75rem] font-bold leading-none tracking-[-0.04em]">{done}</span>
            <span className="num text-lg font-bold text-text-3">/ {total}</span>
          </p>
          <div
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-label={t("trophy.count", { unlocked: done, total })}
          >
            <div className="h-full rounded-full bg-lime transition-[width] duration-500" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          {next && <NextUp def={next} ledger={ledger} />}
        </div>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-1" aria-label={t("trophy.tiers")}>
          {TIERS.map((tier) => {
            const all = TROPHIES.filter((d) => d.tier === tier);
            const got = all.filter((d) => ledger.trophies.unlocked[d.code]).length;
            return (
              <li
                key={tier}
                className="flex min-w-0 flex-col gap-1 rounded-[16px] bg-surface-2 px-3 py-2.5 sm:min-w-44 sm:flex-row sm:items-center sm:gap-2 sm:py-2"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className={`hue-${TIER_HUE[tier]} icon-dot trophy-ring size-3.5 shrink-0 rounded-full`} aria-hidden />
                  <span className="truncate text-sm font-semibold">{t(`trophy.tier.${tier}`)}</span>
                </span>
                <span className="num text-base font-bold sm:ml-auto sm:text-sm">
                  {got}
                  <span className="text-text-3">/{all.length}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <h2 className="mt-8 text-base font-bold">{t("trophy.all")}</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map((d) => (
          <li key={d.code}>
            <TrophyCard def={d} ledger={ledger} onGoal={onGoal} />
          </li>
        ))}
      </ul>

      <p className="mt-8 flex items-start gap-2 text-xs font-medium leading-snug text-text-2">
        <HeartHandshake className="mt-0.5 size-4 shrink-0 text-mint" aria-hidden />
        {t("trophy.promise")}
      </p>
    </div>
  );
}

function NextUp({ def, ledger }: { def: TrophyDef; ledger: Ledger }) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  return (
    <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-text-2">
      <Target className="size-4 shrink-0 text-lime-ink" aria-hidden />
      <span>
        {t("trophy.next")} <span className="font-bold text-text">{t(`trophy.items.${def.code}.name`)}</span> ·{" "}
        {progressText(def, ledger, t, lang)}
      </span>
    </p>
  );
}

function progressText(def: TrophyDef, ledger: Ledger, t: TFunction, lang: string) {
  const p = progress(def, ledger);
  if (def.criteria === "savingsGoal" && ledger.trophies.goal) {
    const goal = ledger.trophies.goal;
    return t("trophy.ofMoney", { have: formatMoney(money(p.value, goal.currency), lang), goal: formatMoney(goal, lang) });
  }
  if (def.criteria.startsWith("debtDown")) return t("trophy.percent", { value: p.value, target: p.target });
  if (def.criteria === "cleanBooks") return t("trophy.accountsFresh", { value: p.value, target: p.target });
  return t("trophy.of", { value: p.value, target: p.target });
}

function TrophyCard({ def, ledger, onGoal }: { def: TrophyDef; ledger: Ledger; onGoal: () => void }) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const when = ledger.trophies.unlocked[def.code];
  const p = progress(def, ledger);
  const name = t(`trophy.items.${def.code}.name`);
  const goal = ledger.trophies.goal;
  const isGoal = def.criteria === "savingsGoal";
  const route = ROUTE[def.code];
  const binary = p.target === 1 && !isGoal;

  return (
    <article
      className={`${card} flex h-full flex-col gap-4 p-5`}
      aria-label={`${name}: ${when ? t("trophy.unlocked") : t("trophy.locked")}`}
    >
      <div className="flex items-start gap-4">
        <TrophyBadge def={def} unlocked={!!when} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`font-bold ${when ? "" : "text-text-2"}`}>{name}</span>
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.6875rem] font-bold text-text-2">
              {t(`trophy.tier.${def.tier}`)}
            </span>
          </p>
          <p className="mt-1 text-sm leading-snug text-text-2">{t(`trophy.items.${def.code}.desc`)}</p>
        </div>
      </div>

      <div className="mt-auto">
        {when ? (
          <p className="text-xs font-semibold text-text-2">
            {t("trophy.unlockedOn", { date: fmtDay(when, lang, { day: "numeric", month: "short", year: "numeric" }) })}
          </p>
        ) : p.needs ? (
          <Needs needs={p.needs} code={def.code} onGoal={onGoal} />
        ) : (
          <>
            {!binary && (
              <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <div className="h-full rounded-full bg-text-3" style={{ width: `${Math.min(100, (p.value / p.target) * 100)}%` }} />
              </div>
            )}
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="num text-xs font-semibold text-text-2">{progressText(def, ledger, t, lang)}</span>
              {isGoal && <GoalButton onGoal={onGoal} />}
              {route && (
                <Link
                  href={route}
                  className={`flex h-8 items-center gap-1 rounded-full px-3 text-xs font-bold hover:bg-surface-2 ${press}`}
                  aria-label={`${t(def.code === "renewalRadar" ? "trophy.startReview" : "trophy.go")}: ${name}`}
                >
                  {t(def.code === "renewalRadar" ? "trophy.startReview" : "trophy.go")} <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              )}
            </div>
          </>
        )}
        {/* Once Rainy Day is earned the goal can still be raised for the next stretch. */}
        {when && isGoal && goal && (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
            <span className="text-xs font-semibold text-text-2">
              {t("trophy.goalIs", { amount: formatMoney(goal, lang) })} ·{" "}
              {t("trophy.saved", { amount: formatMoney(savingsTotal(ledger, goal), lang) })}
            </span>
            <GoalButton onGoal={onGoal} />
          </div>
        )}
      </div>
    </article>
  );
}

function GoalButton({ onGoal }: { onGoal: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onGoal}
      aria-label={t("trophy.goalEdit")}
      className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold hover:bg-surface-2 ${press}`}
    >
      <Pencil className="size-3.5" aria-hidden /> {t("trophy.goalChange")}
    </button>
  );
}

function Needs({ needs, code, onGoal }: { needs: "goal" | "account" | "debt" | "subscription"; code: string; onGoal: () => void }) {
  const { t } = useTranslation();
  const cls = `inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-4 text-xs font-bold hover:bg-surface-3 ${press}`;
  if (needs === "goal") {
    return (
      <button type="button" onClick={onGoal} className={cls}>
        <Target className="size-4" aria-hidden /> {t("trophy.goalSet")}
      </button>
    );
  }
  const href = needs === "account" ? "/accounts" : needs === "debt" ? "/debts" : "/subscriptions";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-semibold text-text-2">{t(`trophy.needs.${needs}`)}</span>
      <Link href={href} className={cls} aria-label={`${t(`trophy.needsCta.${needs}`)} (${t(`trophy.items.${code}.name`)})`}>
        {t(`trophy.needsCta.${needs}`)} <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8" aria-busy="true">
      <div className="h-7 w-40 animate-pulse rounded-full bg-surface" />
      <div className="mt-6 h-40 animate-pulse rounded-card bg-surface" />
      <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-card bg-surface" />
        ))}
      </div>
    </div>
  );
}
