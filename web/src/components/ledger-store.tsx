"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import { X } from "lucide-react";
import { TrophyBadge } from "@/components/trophies/badge";
import { awardTrophies, TROPHIES } from "@/lib/trophies";
import { demoLedger } from "@/lib/demo-ledger";
import type { Ledger } from "@/lib/ledger";
import { toDay } from "@/lib/recurrence";
import { deserialize, emptyLedger, LEDGER_STORAGE_KEY, serialize, type Source } from "@/lib/store";

interface Store {
  /** Null until the browser has read the saved data. */
  ledger: Ledger | null;
  source: Source;
  /**
   * Apply a change and save it. `message` shows a toast; with `undo` the toast
   * offers to put the previous ledger back.
   */
  update: (change: (l: Ledger) => Ledger, message?: string, opts?: { undo?: boolean }) => void;
  /** Replace everything with an empty wallet that belongs to the person. */
  startFresh: () => void;
  /** Go back to the sample data. */
  loadSample: () => void;
}

const StoreContext = createContext<Store | null>(null);

/** Today in the person's own calendar, written as a UTC day string. */
function localToday() {
  const now = new Date();
  return toDay(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function load(): { ledger: Ledger; source: Source } {
  const today = localToday();
  const saved = deserialize(localStorage.getItem(LEDGER_STORAGE_KEY), today);
  if (!saved) return { ledger: demoLedger(), source: "sample" };
  // Anything earned before trophies were tracked (or in another tab) is stamped quietly, without a celebration.
  return { ledger: awardTrophies(saved.ledger).ledger, source: saved.source };
}

export function newId() {
  return crypto.randomUUID();
}

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ ledger: Ledger | null; source: Source }>({ ledger: null, source: "sample" });
  const [toast, setToast] = useState<{ id: number; message: string; undo?: { ledger: Ledger; source: Source } } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Trophies unlocked by the last change, shown one at a time.
  const [cheers, setCheers] = useState<string[]>([]);
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    // Saved data lives in the browser, so it is read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(load());
    // Another tab saved a change: pick it up.
    const onStorage = (e: StorageEvent) => {
      if (e.key === LEDGER_STORAGE_KEY || e.key === null) setState(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((ledger: Ledger, source: Source) => {
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, serialize(ledger, source));
    } catch {
      // Storage full or blocked: keep working in memory for this visit.
    }
    setState({ ledger, source });
  }, []);

  const show = useCallback((message: string, undo?: { ledger: Ledger; source: Source }) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), message, undo });
    timer.current = setTimeout(() => setToast(null), undo ? 7000 : 4000);
  }, []);

  const update = useCallback<Store["update"]>(
    (change, message, opts) => {
      const prev = latest.current;
      if (!prev.ledger) return;
      const { ledger: next, codes } = awardTrophies(change(prev.ledger));
      commit(next, prev.source);
      if (message) show(message, opts?.undo ? { ledger: prev.ledger, source: prev.source } : undefined);
      if (codes.length) setCheers((c) => [...c, ...codes.filter((code) => !c.includes(code))]);
    },
    [commit, show],
  );

  // A celebration is short: it leaves by itself after a few seconds, and the next one (if any) follows.
  useEffect(() => {
    if (!cheers.length) return;
    clearTimeout(cheerTimer.current);
    cheerTimer.current = setTimeout(() => setCheers((c) => c.slice(1)), 6000);
    return () => clearTimeout(cheerTimer.current);
  }, [cheers]);

  const startFresh = useCallback(() => {
    setCheers([]);
    commit(emptyLedger(localToday()), "own");
  }, [commit]);
  const loadSample = useCallback(() => {
    localStorage.removeItem(LEDGER_STORAGE_KEY);
    setState({ ledger: demoLedger(), source: "sample" });
  }, []);

  return (
    <StoreContext.Provider value={{ ...state, update, startFresh, loadSample }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5rem)] z-50 flex flex-col items-center gap-2 lg:bottom-6"
      >
        {cheers[0] && <Cheer key={cheers[0]} code={cheers[0]} more={cheers.length - 1} onClose={() => setCheers((c) => c.slice(1))} />}
        {toast && (
          <div
            key={toast.id}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-text py-2 pl-5 pr-2 text-sm font-semibold text-bg shadow-card motion-safe:animate-[toast-in_180ms_ease-out]"
          >
            <span className="min-w-0 flex-1 truncate">{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  commit(toast.undo!.ledger, toast.undo!.source);
                  setToast(null);
                }}
                className="h-9 shrink-0 rounded-full bg-lime px-4 text-xs font-bold text-on-lime"
              >
                {t("upcoming.undo")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label={t("edit.dismiss")}
              className="grid size-9 shrink-0 place-items-center rounded-full opacity-70 hover:opacity-100"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </StoreContext.Provider>
  );
}

/** "Trophy unlocked": a small card above the toast. Skippable, and the pop is off under reduced motion. */
function Cheer({ code, more, onClose }: { code: string; more: number; onClose: () => void }) {
  const { t } = useTranslation();
  const def = TROPHIES.find((d) => d.code === code);
  if (!def) return null;
  return (
    <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card bg-surface p-3 pr-2 shadow-card ring-1 ring-line motion-safe:animate-[toast-in_200ms_ease-out]">
      <span className="motion-safe:animate-[trophy-pop_520ms_cubic-bezier(0.2,0.9,0.3,1.2)]">
        <TrophyBadge def={def} unlocked size="md" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-[0.06em] text-text-2">
          {t("trophy.unlocked")}
          {more > 0 && <span className="normal-case tracking-normal"> · {t("trophy.more", { count: more })}</span>}
        </p>
        <p className="truncate font-bold">{t(`trophy.items.${code}.name`)}</p>
      </div>
      <Link
        href="/trophies"
        onClick={onClose}
        className="h-9 shrink-0 content-center rounded-full bg-lime px-4 text-xs font-bold text-on-lime"
      >
        {t("trophy.see")}
      </Link>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("edit.dismiss")}
        className="grid size-9 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-2 hover:text-text"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function useLedger(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useLedger must be used inside <LedgerProvider>");
  return ctx;
}

/** Sample data stores i18n keys ("demo.flow.rent"); a person's own entries are plain text. */
export function useLabel() {
  const { t } = useTranslation();
  return (label: string | undefined) => (!label ? "" : label.startsWith("demo.") ? t(label) : label);
}
