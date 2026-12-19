"use client";

// The owner's free preview of the assistant: a chat that asks the server (/api/assistant/ask),
// which reads the saved wallet and answers with rules, plus a panel to teach it.

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Check, LoaderCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { useLabel, useLedger } from "@/components/ledger-store";
import { usePrefs } from "@/components/providers";
import { fmtDay } from "@/components/map/format";
import { Segmented } from "@/components/map/segmented";
import type { BotConfig, Line, Reply, Val } from "@/lib/ai/rules";
import { LIMITS } from "@/lib/ai/rules";
import type { Currency } from "@/lib/money";
import { formatMoney } from "@/lib/money";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const ease = [0.16, 1, 0.3, 1] as const;

type Notice = "noKey" | "aiDown" | "dailyCap";
type Msg =
  { id: number; from: "me"; text: string } | { id: number; from: "bot"; reply: Reply } | { id: number; from: "error"; key: string };

// ── Chat ────────────────────────────────────────────────────────────────────

export function OwnerChat() {
  const { t } = useTranslation();
  const { currency, lang } = usePrefs();
  const { ledger } = useLedger();
  const [engine, setEngine] = useState<"ai" | "rules" | null>(null);
  const [aiReady, setAiReady] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // What the AI model may see of this chat: your questions and its own words, never the app's figures.
  const history = useRef<{ role: "user" | "assistant"; text: string }[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState(false);
  const seq = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // The asker's own date (their time zone), so "today" matches what the rest of the app shows.
  const today = ledger?.today ?? new Date().toISOString().slice(0, 10);

  // Saves "AI · Claude Haiku" as the answering engine (the server records the consent).
  async function switchToAi() {
    setSwitching(true);
    const current = await fetch("/api/assistant/config", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ config: BotConfig }>) : null))
      .catch(() => null);
    const res = current
      ? await fetch("/api/assistant/config", {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...current.config, engine: "ai" }),
        }).catch(() => null)
      : null;
    if (res?.ok) {
      setEngine("ai");
      setNotice(null);
    } else {
      setNotice("aiDown");
    }
    setSwitching(false);
    input.current?.focus();
  }

  async function ask(question: string, show = true) {
    const id = ++seq.current;
    if (show) setMsgs((m) => [...m, { id, from: "me", text: question }]);
    setBusy(true);
    const res = await fetch("/api/assistant/ask", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, today, currency, lang, history: question === "__hello" ? [] : history.current.slice(-8) }),
    }).catch(() => null);
    const reply = ++seq.current;
    if (res?.ok) {
      const body = (await res.json()) as {
        reply: Reply;
        sample: boolean;
        engine: "ai" | "rules";
        notice?: Notice;
        memo?: string;
        aiReady?: boolean;
      };
      setSample(body.sample);
      setEngine(body.engine);
      setAiReady(!!body.aiReady);
      setNotice(body.notice ?? null);
      if (show) {
        history.current.push({ role: "user", text: question.slice(0, 600) });
        if (body.memo) history.current.push({ role: "assistant", text: body.memo.slice(0, 600) });
        history.current = history.current.slice(-8);
      }
      setMsgs((m) => [...m, { id: reply, from: "bot", reply: body.reply }]);
    } else {
      setMsgs((m) => [...m, { id: reply, from: "error", key: res?.status === 429 ? "bot.slow" : "bot.failed" }]);
    }
    setBusy(false);
  }

  // Open with a check of everything, like a friend who's been watching your money.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void ask("__hello", false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    void ask(q.slice(0, 300));
  }

  const last = [...msgs].reverse().find((m) => m.from === "bot");
  const next = last && last.from === "bot" ? last.reply.next : ["status", "balance", "afford"];

  return (
    <section
      aria-label={t("bot.tabChat")}
      className={`${card} mt-4 flex h-[max(24rem,calc(100dvh-19rem))] lg:h-[min(72dvh,46rem)] flex-col overflow-hidden`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface-2 px-5 py-2 text-xs font-semibold text-text-2">
        {engine && (
          <span className="inline-flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${engine === "ai" ? "bg-lime-ink" : "bg-text-3"}`} aria-hidden />
            {t(engine === "ai" ? "bot.engineAi" : "bot.engineRules")}
          </span>
        )}
        {notice && <span className="text-coral">{t(`bot.notice.${notice}`)}</span>}
        {/* One tap to answer with Claude instead of keywords (the same choice as in Rules; it counts as consent). */}
        {engine === "rules" && aiReady && (
          <button
            type="button"
            disabled={switching}
            onClick={() => void switchToAi()}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-lime px-3 text-xs font-bold text-on-lime transition-transform duration-150 active:scale-95 disabled:opacity-60"
          >
            <Sparkles className="size-3.5" aria-hidden />
            {t("bot.useAi")}
          </button>
        )}
        {sample && <span>{t("bot.sample")}</span>}
      </div>

      <div ref={list} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6" aria-live="polite">
        <AnimatePresence initial={false}>
          {msgs.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease }}>
              {m.from === "me" ? (
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-text px-3.5 py-2.5 text-sm font-semibold text-bg">
                  <span className="sr-only">{t("bot.you")}: </span>
                  {m.text}
                </p>
              ) : (
                <BotBubble>
                  {m.from === "bot" ? (
                    m.reply.lines.map((line, i) => <LineView key={i} line={line} currency={currency} />)
                  ) : (
                    <p className="text-sm font-semibold text-coral">{t(m.key)}</p>
                  )}
                </BotBubble>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {busy && (
          <BotBubble>
            <p className="flex items-center gap-2 text-sm text-text-2">
              <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
              {t("bot.thinking")}
            </p>
          </BotBubble>
        )}
      </div>

      <div className="border-t border-line px-3 pb-3 pt-2.5 sm:px-4">
        <p className="px-1 text-[0.7rem] font-bold uppercase tracking-wider text-text-3">{t("bot.tryAsking")}</p>
        <div className="-mx-3 mt-1.5 flex gap-2 overflow-x-auto px-3 pb-2 sm:-mx-4 sm:px-4">
          {next.map((k) => (
            <button
              key={k}
              type="button"
              disabled={busy}
              onClick={() => void ask(t(`bot.ask.${k}`))}
              className={`h-9 shrink-0 whitespace-nowrap rounded-full bg-surface-2 px-3.5 text-xs font-bold text-text hover:bg-surface-3 disabled:opacity-60 ${press}`}
            >
              {t(`bot.ask.${k}`)}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="flex items-center gap-2">
          <label htmlFor="bot-q" className="sr-only">
            {t("bot.placeholder")}
          </label>
          <input
            id="bot-q"
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            autoComplete="off"
            placeholder={t("bot.placeholder")}
            className="h-12 min-w-0 flex-1 rounded-full bg-surface-2 px-4 text-[0.95rem] outline-none placeholder:text-text-3 focus-visible:ring-2 focus-visible:ring-lime-ink"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            aria-label={t("bot.send")}
            className={`grid size-12 shrink-0 place-items-center rounded-full bg-lime text-on-lime disabled:opacity-50 ${press}`}
          >
            <ArrowUp className="size-5" strokeWidth={2.4} aria-hidden />
          </button>
        </form>
      </div>
    </section>
  );
}

function BotBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-end gap-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-lime text-on-lime" aria-hidden>
        <Sparkles className="size-4" strokeWidth={2.2} />
      </span>
      <div className="max-w-[88%] space-y-2.5 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3">{children}</div>
    </div>
  );
}

const TONE = { good: "bg-mint", warn: "bg-apricot", bad: "bg-coral" } as const;

function LineView({ line, currency }: { line: Line; currency: Currency }) {
  const { t } = useTranslation();
  const fmt = useFormat(currency);
  const values = Object.fromEntries(Object.entries(line.values ?? {}).map(([k, v]) => [k, typeof v === "number" ? v : fmt(v)]));
  return (
    <div>
      <p className="flex gap-2 text-sm leading-snug">
        {line.tone && <span className={`mt-[0.4rem] size-2 shrink-0 rounded-full ${TONE[line.tone]}`} aria-hidden />}
        <span>{t(`bot.say.${line.key}`, values)}</span>
      </p>
      {line.items && line.items.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-xl bg-surface">
          {line.items.map((item, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 px-3 py-2 text-[0.8rem]">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{fmt(item.label)}</span>
                {item.note !== undefined && <span className="block text-[0.7rem] text-text-3">{fmt(item.note)}</span>}
              </span>
              {item.value !== undefined && <span className="num shrink-0 font-bold">{fmt(item.value)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Turns a value from the server into text in the person's language. */
function useFormat(currency: Currency) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const label = useLabel();
  void currency;
  return (v: Val): string => {
    if (typeof v === "number") return String(v);
    if (typeof v === "string") return v;
    if ("money" in v) return formatMoney(v.money, lang);
    if ("day" in v) return fmtDay(v.day, lang, { weekday: "short", day: "numeric", month: "short" });
    if ("label" in v) return label(v.label);
    if ("cat" in v) return t(`expenses.cat.${v.cat}`);
    return t(`bot.${v.t}`);
  };
}

// ── Rules ───────────────────────────────────────────────────────────────────

type Draft = {
  name: string;
  cushion: string;
  cushionCurrency: Currency;
  rules: { keywords: string; reply: string }[];
  engine: "ai" | "rules";
};
type SaveState = "idle" | "saving" | "saved" | "invalid" | "failed";

export function BotRules() {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [state, setState] = useState<SaveState>("idle");
  const [hasKey, setHasKey] = useState(true);

  useEffect(() => {
    let live = true;
    fetch("/api/assistant/config", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { config: BotConfig; hasKey: boolean } | null) => {
        if (!live || !b) return;
        setHasKey(b.hasKey);
        const c = b.config;
        setDraft({
          name: c.name,
          cushion: c.cushion ? String(c.cushion) : "",
          cushionCurrency: c.cushionCurrency,
          rules: c.rules.map((r) => ({ keywords: r.keywords.join(", "), reply: r.reply })),
          engine: c.engine,
        });
      })
      .catch(() => live && setState("failed"));
    return () => {
      live = false;
    };
  }, []);

  if (!draft) {
    return <div className={`${card} mt-4 h-72 animate-pulse`} />;
  }

  const edit = (patch: Partial<Draft>) => {
    setDraft({ ...draft, ...patch });
    setState("idle");
  };
  const editRule = (i: number, patch: Partial<Draft["rules"][number]>) =>
    edit({ rules: draft.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  async function save() {
    if (!draft) return;
    const rules = draft.rules.map((r) => ({
      keywords: r.keywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, LIMITS.keywords),
      reply: r.reply.trim(),
    }));
    const cushion = Number(draft.cushion.replace(/[\s,]/g, "")) || 0;
    if (!draft.name.trim() || rules.some((r) => !r.keywords.length || !r.reply)) {
      setState("invalid");
      return;
    }
    setState("saving");
    const res = await fetch("/api/assistant/config", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: draft.name.trim(),
        cushion: Math.max(0, cushion),
        cushionCurrency: draft.cushionCurrency,
        rules,
        engine: draft.engine,
      }),
    }).catch(() => null);
    setState(res?.ok ? "saved" : "failed");
  }

  const field = "mt-1.5 w-full rounded-2xl bg-surface-2 px-4 text-[0.95rem] outline-none focus-visible:ring-2 focus-visible:ring-lime-ink";

  return (
    <section aria-labelledby="rules-title" className={`${card} mt-4 p-5 sm:p-7`}>
      <h2 id="rules-title" className="text-lg font-bold tracking-[-0.02em]">
        {t("bot.rules.title")}
      </h2>
      <p className="mt-1 max-w-xl text-sm text-text-2">{t("bot.rules.body")}</p>

      {/* Who answers: the free built-in rules, or the AI model (the owner's consent to send the rounded summary). */}
      <div className="mt-6 rounded-2xl bg-surface-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-bold">{t("bot.rules.engine")}</span>
          <Segmented
            size="sm"
            label={t("bot.rules.engine")}
            value={draft.engine}
            onChange={(v) => edit({ engine: v })}
            options={[
              { value: "rules", label: t("bot.rules.engineRules") },
              { value: "ai", label: t("bot.rules.engineAi") },
            ]}
          />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-text-2">
          {t(draft.engine === "ai" ? "bot.rules.engineAiHint" : "bot.rules.engineRulesHint")}
        </p>
        {draft.engine === "ai" && !hasKey && <p className="mt-2 text-xs font-semibold text-coral">{t("bot.rules.noKey")}</p>}
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-bold text-text-2">{t("bot.rules.name")}</span>
          <input value={draft.name} maxLength={LIMITS.name} onChange={(e) => edit({ name: e.target.value })} className={`${field} h-12`} />
        </label>
        <div>
          <label htmlFor="cushion" className="text-xs font-bold text-text-2">
            {t("bot.rules.cushion")}
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="cushion"
              inputMode="decimal"
              value={draft.cushion}
              placeholder="0"
              onChange={(e) => edit({ cushion: e.target.value.replace(/[^\d.,\s]/g, "").slice(0, 14) })}
              className={`${field} num mt-0 h-12 min-w-0 flex-1`}
            />
            <Segmented
              size="sm"
              label={t("bot.rules.cushion")}
              value={draft.cushionCurrency}
              onChange={(v) => edit({ cushionCurrency: v })}
              options={[
                { value: "ALL", label: t("home.lek") },
                { value: "EUR", label: "EUR" },
              ]}
            />
          </div>
          <p className="mt-1.5 text-xs text-text-3">{t("bot.rules.cushionHint")}</p>
        </div>
      </div>

      <h3 className="mt-8 text-sm font-bold">{t("bot.rules.custom")}</h3>
      <p className="mt-0.5 max-w-xl text-xs text-text-3">{t("bot.rules.customHint")}</p>

      {draft.rules.length === 0 && (
        <p className="mt-4 rounded-2xl border-2 border-dashed border-line px-4 py-5 text-sm text-text-2">{t("bot.rules.empty")}</p>
      )}
      <ul className="mt-4 space-y-3">
        {draft.rules.map((r, i) => (
          <li key={i} className="rounded-2xl bg-surface-2 p-4">
            <div className="flex items-start gap-3">
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <label className="block">
                  <span className="text-xs font-bold text-text-2">{t("bot.rules.keywords")}</span>
                  <input
                    value={r.keywords}
                    maxLength={LIMITS.keyword * LIMITS.keywords}
                    placeholder={t("bot.rules.example")}
                    onChange={(e) => editRule(i, { keywords: e.target.value })}
                    className="mt-1.5 h-11 w-full rounded-xl bg-surface px-3 text-sm outline-none placeholder:text-text-3 focus-visible:ring-2 focus-visible:ring-lime-ink"
                  />
                  <span className="mt-1 block text-[0.7rem] text-text-3">{t("bot.rules.keywordsHint")}</span>
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-text-2">{t("bot.rules.reply")}</span>
                  <textarea
                    value={r.reply}
                    maxLength={LIMITS.reply}
                    rows={2}
                    placeholder={t("bot.rules.exampleReply")}
                    onChange={(e) => editRule(i, { reply: e.target.value })}
                    className="mt-1.5 w-full resize-y rounded-xl bg-surface px-3 py-2.5 text-sm outline-none placeholder:text-text-3 focus-visible:ring-2 focus-visible:ring-lime-ink"
                  />
                </label>
              </div>
              <button
                type="button"
                aria-label={t("bot.rules.remove")}
                onClick={() => edit({ rules: draft.rules.filter((_, j) => j !== i) })}
                className={`mt-6 grid size-10 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3 hover:text-coral ${press}`}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {draft.rules.length < LIMITS.rules && (
        <button
          type="button"
          onClick={() => edit({ rules: [...draft.rules, { keywords: "", reply: "" }] })}
          className={`mt-3 inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold text-lime-ink hover:bg-lime/10 ${press}`}
        >
          <Plus className="size-4" strokeWidth={2.6} aria-hidden />
          {t("bot.rules.add")}
        </button>
      )}

      <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <button
          type="button"
          onClick={() => void save()}
          disabled={state === "saving"}
          className={`inline-flex h-12 items-center gap-2 rounded-full bg-lime px-7 text-sm font-bold text-on-lime disabled:opacity-70 ${press}`}
        >
          {state === "saving" ? (
            <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
          ) : state === "saved" ? (
            <Check className="size-4" strokeWidth={2.8} aria-hidden />
          ) : null}
          {t(state === "saving" ? "bot.rules.saving" : state === "saved" ? "bot.rules.saved" : "bot.rules.save")}
        </button>
        <p role="status" className="text-sm font-semibold text-coral">
          {state === "invalid" ? t("bot.rules.invalid") : state === "failed" ? t("bot.rules.failed") : ""}
        </p>
      </div>
    </section>
  );
}
