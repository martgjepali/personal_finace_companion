"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Segmented } from "@/components/map/segmented";
import { BotRules, OwnerChat } from "./owner-preview";
import { Bell, BellOff, Calculator, Check, LoaderCircle, Lock, PieChart, Radar, Sparkles, TrendingDown, X } from "lucide-react";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

const FEATURES = [
  { key: "f1", icon: Calculator, hue: "hue-lime" },
  { key: "f2", icon: Radar, hue: "hue-coral" },
  { key: "f3", icon: PieChart, hue: "hue-sky" },
  { key: "f4", icon: TrendingDown, hue: "hue-peri" },
] as const;

type Interest = { state: "loading" } | { state: "ready"; interested: boolean };
type Tab = "chat" | "rules" | "members";

/** The AI assistant: a future paid feature. Today this page explains it and lets people ask to be told when it launches. */
export function AssistantView() {
  const { t } = useTranslation();
  const router = useRouter();
  const [interest, setInterest] = useState<Interest>({ state: "loading" });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");

  useEffect(() => {
    let live = true;
    fetch("/api/assistant", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { interested: false }))
      .then((b: { interested: boolean; preview?: boolean }) => {
        if (!live) return;
        setInterest({ state: "ready", interested: b.interested });
        setPreview(!!b.preview);
      })
      .catch(() => live && setInterest({ state: "ready", interested: false }));
    return () => {
      live = false;
    };
  }, []);

  async function setInterested(interested: boolean) {
    setSaving(true);
    setFailed(false);
    const res = await fetch("/api/assistant", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ interested }),
    }).catch(() => null);
    if (res?.ok) setInterest({ state: "ready", interested });
    else setFailed(true);
    setSaving(false);
  }

  const on = interest.state === "ready" && interest.interested;

  return (
    <div className="mx-auto w-full max-w-[60rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("ai.title")}</h1>
        <span className="rounded-full bg-text px-2.5 py-1 text-[0.7rem] font-bold text-bg">{t("ai.badge")}</span>
        {/* Back to where you came from (or Home when the chat was opened directly, e.g. in the installed app). */}
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          aria-label={t("ai.close")}
          title={t("ai.close")}
          className="ml-auto grid size-11 shrink-0 place-items-center rounded-full bg-surface text-text-2 shadow-card transition-transform duration-150 hover:text-text active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-ink"
        >
          <X className="size-5" strokeWidth={2} aria-hidden />
        </button>
      </header>

      {/* The owner gets a free, rule-based preview; members see what's coming. */}
      {preview && (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex max-w-xl items-start gap-2 text-sm text-text-2">
            <span className="mt-0.5 shrink-0 rounded-full bg-lime px-2 py-0.5 text-[0.7rem] font-bold text-on-lime">
              {t("bot.preview")}
            </span>
            <span>{t("bot.previewNote")}</span>
          </p>
          <Segmented
            label={t("ai.title")}
            value={tab}
            onChange={setTab}
            options={[
              { value: "chat", label: t("bot.tabChat") },
              { value: "rules", label: t("bot.tabRules") },
              { value: "members", label: t("bot.tabMembers") },
            ]}
          />
        </div>
      )}
      {preview && tab === "chat" && <OwnerChat />}
      {preview && tab === "rules" && <BotRules />}

      {(!preview || tab === "members") && (
        <>
          {/* Hero: what it is, and the one thing to do today */}
          <section aria-labelledby="ai-hero" className={`${card} relative mt-5 overflow-hidden p-6 sm:p-8`}>
            <div
              className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full opacity-60 blur-3xl"
              style={{ background: "radial-gradient(circle, var(--lime), transparent 70%)" }}
              aria-hidden
            />
            <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center">
              <div>
                <span className="grid size-12 place-items-center rounded-2xl bg-lime text-on-lime" aria-hidden>
                  <Sparkles className="size-6" strokeWidth={2} />
                </span>
                <h2 id="ai-hero" className="mt-5 max-w-md text-2xl font-bold leading-tight tracking-[-0.03em] sm:text-[2rem]">
                  {t("ai.heroTitle")}
                </h2>
                <p className="mt-2 max-w-md text-[0.95rem] leading-relaxed text-text-2">{t("ai.heroBody")}</p>

                <div className="mt-6 min-h-[5.5rem]" aria-live="polite">
                  {interest.state === "loading" ? (
                    <div className="h-12 w-64 animate-pulse rounded-full bg-surface-2" />
                  ) : on ? (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <p className="flex items-center gap-2 text-base font-bold">
                        <span className="grid size-7 place-items-center rounded-full bg-lime text-on-lime" aria-hidden>
                          <Check className="size-4" strokeWidth={2.8} />
                        </span>
                        {t("ai.onList")}
                      </p>
                      <p className="mt-1 text-sm text-text-2">{t("ai.onListBody")}</p>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void setInterested(false)}
                        className={`mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-text-2 hover:bg-surface-2 hover:text-text disabled:opacity-60 ${press}`}
                      >
                        <BellOff className="size-3.5" aria-hidden />
                        {t("ai.leave")}
                      </button>
                    </motion.div>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void setInterested(true)}
                      className={`inline-flex h-12 items-center gap-2 rounded-full bg-lime px-6 text-sm font-bold text-on-lime disabled:opacity-70 ${press}`}
                    >
                      {saving ? (
                        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
                      ) : (
                        <Bell className="size-4" aria-hidden />
                      )}
                      {t("ai.notify")}
                    </button>
                  )}
                  {failed && (
                    <p role="alert" className="mt-2 text-sm font-semibold text-coral">
                      {t("ai.failed")}
                    </p>
                  )}
                </div>
              </div>

              {/* A sample exchange, clearly labelled: nothing here is generated. */}
              <figure className="rounded-2xl bg-surface-2 p-4">
                <figcaption className="text-[0.7rem] font-bold uppercase tracking-wider text-text-3">{t("ai.exampleLabel")}</figcaption>
                <p className="ml-auto mt-3 w-fit max-w-[85%] rounded-2xl rounded-br-md bg-text px-3.5 py-2.5 text-sm font-semibold text-bg">
                  {t("ai.exampleQ")}
                </p>
                <div className="mt-3 flex items-end gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-lime text-on-lime" aria-hidden>
                    <Sparkles className="size-3.5" strokeWidth={2.2} />
                  </span>
                  <p className="max-w-[88%] rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 text-sm leading-snug shadow-card">
                    {t("ai.exampleA")}
                  </p>
                </div>
              </figure>
            </div>
          </section>

          <section aria-labelledby="ai-what" className="mt-8">
            <h2 id="ai-what" className="text-base font-bold tracking-[-0.01em]">
              {t("ai.whatTitle")}
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {FEATURES.map(({ key, icon: Icon, hue }) => (
                <li key={key} className={`${card} flex gap-4 p-5`}>
                  <span className={`${hue} icon-dot grid size-11 shrink-0 place-items-center rounded-full`} aria-hidden>
                    <Icon className="size-5" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold">{t(`ai.${key}Title`)}</h3>
                    <p className="mt-1 text-sm leading-snug text-text-2">{t(`ai.${key}Body`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-labelledby="ai-privacy"
            className={`${card} hue-mint mt-8 flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6`}
          >
            <span className="icon-dot grid size-11 shrink-0 place-items-center rounded-full" aria-hidden>
              <Lock className="size-5" strokeWidth={1.9} />
            </span>
            <div>
              <h2 id="ai-privacy" className="text-base font-bold">
                {t("ai.privacyTitle")}
              </h2>
              <ul className="mt-2 grid gap-1.5 text-sm text-text-2">
                {[1, 2, 3].map((n) => (
                  <li key={n} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-mint" strokeWidth={2.4} aria-hidden />
                    {t(`ai.privacy${n}`)}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
