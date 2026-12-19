"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { TrophyBadge } from "@/components/trophies/badge";
import { awardTrophies, TROPHIES } from "@/lib/trophies";
import { demoLedger } from "@/lib/demo-ledger";
import type { Ledger } from "@/lib/ledger";
import { toDay } from "@/lib/recurrence";
import { deserialize, emptyLedger, LEDGER_STORAGE_KEY, serialize, type Source } from "@/lib/store";

interface Store {
  /** Null until the wallet has loaded from the server. */
  ledger: Ledger | null;
  source: Source;
  /** The signed-in account's email, once known. */
  email: string | null;
  /** "admin" can open the admin panel. */
  role: "user" | "admin" | null;
  /** Signed in with a temporary password from an admin: asked to choose their own. */
  mustChangePassword: boolean;
  /** Call after the password was changed, to drop the reminder. */
  passwordChanged: () => void;
  /** "saving" while a change is on its way to the server; "unsaved" if it couldn't get there yet. */
  sync: "idle" | "saving" | "unsaved";
  /**
   * Apply a change and save it. `message` shows a toast; with `undo` the toast
   * offers to put the previous ledger back.
   */
  update: (change: (l: Ledger) => Ledger, message?: string, opts?: { undo?: boolean }) => void;
  /** Replace everything with an empty wallet that belongs to the person. */
  startFresh: () => void;
  /** Go back to the sample data. */
  loadSample: () => void;
  signOut: () => Promise<void>;
  /** Delete the account and everything in it. "lastAdmin": the only admin can't leave. */
  deleteAccount: () => Promise<"ok" | "lastAdmin" | "failed">;
}

const StoreContext = createContext<Store | null>(null);

/** Pages that stand outside the app; the wallet isn't loaded there. */
export const AUTH_PATHS = ["/login", "/register", "/waiting"];

/** Today in the person's own calendar, written as a UTC day string. */
function localToday() {
  const now = new Date();
  return toDay(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

/** Server text → ledger. Anything earned before trophies were tracked is stamped quietly, without a celebration. */
function parse(data: string | null): { ledger: Ledger; source: Source } {
  const saved = deserialize(data, localToday());
  if (!saved) return { ledger: demoLedger(), source: "sample" };
  return { ledger: awardTrophies(saved.ledger).ledger, source: saved.source };
}

/** Same-origin JSON request; the server rejects anything else (CSRF check). */
function api(path: string, method = "GET", body?: unknown) {
  return fetch(path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** The server answered: signed out (go and sign in) or not let in yet (go and wait). True if we're leaving. */
function leaveIfLockedOut(res: Response): boolean {
  if (res.status === 401) {
    void toSignIn();
    return true;
  }
  if (res.status === 403) {
    location.replace("/waiting");
    return true;
  }
  return false;
}

/** The session is gone: clear the cookie and go to sign-in, coming back here afterwards. */
async function toSignIn() {
  await api("/api/auth/logout", "POST").catch(() => {});
  const here = location.pathname + location.search;
  location.replace(here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`);
}

export function newId() {
  return crypto.randomUUID();
}

type Snap = { ledger: Ledger; source: Source };

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const onAuthPage = AUTH_PATHS.includes(pathname);
  const [state, setState] = useState<{ ledger: Ledger | null; source: Source }>({ ledger: null, source: "sample" });
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<Store["role"]>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const passwordChanged = useCallback(() => setMustChangePassword(false), []);
  const [sync, setSync] = useState<Store["sync"]>("idle");
  const [loadFailed, setLoadFailed] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; undo?: Snap } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Trophies unlocked by the last change, shown one at a time.
  const [cheers, setCheers] = useState<string[]>([]);
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // Saving: one request at a time, always the newest copy, based on the version last read.
  const version = useRef<number | null>(null);
  const pending = useRef<Snap | null>(null);
  const inFlight = useRef(false);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [retryTick, setRetryTick] = useState(0);

  const show = useCallback((message: string, undo?: Snap) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), message, undo });
    timer.current = setTimeout(() => setToast(null), undo ? 7000 : 4000);
  }, []);

  const flush = useCallback(async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    // Keep sending until nothing newer is waiting.
    while (pending.current) {
      const snap = pending.current;
      pending.current = null;
      setSync("saving");
      try {
        const res = await api("/api/wallet", "PUT", { version: version.current, data: serialize(snap.ledger, snap.source) });
        if (leaveIfLockedOut(res)) {
          inFlight.current = false;
          return;
        }
        if (res.status === 409) {
          // Another device saved first: show its copy rather than overwrite it.
          const body = (await res.json()) as { version: number | null; data: string | null };
          version.current = body.version;
          pending.current = null;
          setState(parse(body.data));
          show(t("sync.conflict"));
        } else if (res.ok) {
          version.current = ((await res.json()) as { version: number }).version;
        } else {
          throw new Error(String(res.status));
        }
      } catch {
        // Offline or the server hiccuped: keep the newest copy and try again shortly.
        pending.current ??= snap;
        inFlight.current = false;
        setSync("unsaved");
        clearTimeout(retry.current);
        retry.current = setTimeout(() => setRetryTick((n) => n + 1), 5000);
        return;
      }
    }
    inFlight.current = false;
    setSync("idle");
  }, [show, t]);
  // A failed save asks for another try a few seconds later.
  useEffect(() => {
    if (retryTick) void flush();
  }, [retryTick, flush]);

  const commit = useCallback(
    (ledger: Ledger, source: Source) => {
      setState({ ledger, source });
      pending.current = { ledger, source };
      void flush();
    },
    [flush],
  );

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const res = await api("/api/wallet");
      if (leaveIfLockedOut(res)) return;
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as {
        email: string;
        role: Store["role"];
        mustChangePassword?: boolean;
        version: number | null;
        data: string | null;
      };
      setEmail(body.email);
      setRole(body.role);
      setMustChangePassword(!!body.mustChangePassword);
      version.current = body.version;
      if (body.data !== null) return setState(parse(body.data));

      // First visit to this account: a wallet kept in this browser before accounts existed moves in.
      const local = deserialize(localStorage.getItem(LEDGER_STORAGE_KEY), localToday());
      if (local?.source === "own") {
        commit(awardTrophies(local.ledger).ledger, "own");
        localStorage.removeItem(LEDGER_STORAGE_KEY);
        show(t("sync.moved"));
      } else {
        localStorage.removeItem(LEDGER_STORAGE_KEY);
        setState({ ledger: demoLedger(), source: "sample" });
      }
    } catch {
      setLoadFailed(true);
    }
  }, [commit, show, t]);

  useEffect(() => {
    if (onAuthPage) return;
    // The wallet lives on the server, so it is read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [onAuthPage, load]);

  // Coming back to the tab: pick up changes saved from another device, unless ours are still on the way.
  useEffect(() => {
    if (onAuthPage) return;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || inFlight.current || pending.current) return;
      const res = await api("/api/wallet").catch(() => null);
      if (!res) return;
      if (leaveIfLockedOut(res)) return;
      if (!res.ok) return;
      const body = (await res.json()) as { version: number | null; data: string | null };
      if (body.version !== version.current && !pending.current && !inFlight.current) {
        version.current = body.version;
        setState(parse(body.data));
      }
    };
    const online = () => void flush();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", online);
    // Leaving with a change not yet saved: let the browser ask first.
    const leave = (e: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", leave);
    };
  }, [onAuthPage, flush]);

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
    pending.current = null;
    void api("/api/wallet", "DELETE").then((res) => {
      if (res.ok) version.current = null;
    });
    setState({ ledger: demoLedger(), source: "sample" });
  }, []);

  const signOut = useCallback(async () => {
    await api("/api/auth/logout", "POST").catch(() => {});
    location.replace("/login");
  }, []);

  const deleteAccount = useCallback(async () => {
    const res = await api("/api/account", "DELETE").catch(() => null);
    if (res?.ok) return "ok" as const;
    return res?.status === 409 ? ("lastAdmin" as const) : ("failed" as const);
  }, []);

  return (
    <StoreContext.Provider
      value={{ ...state, email, role, mustChangePassword, passwordChanged, sync, update, startFresh, loadSample, signOut, deleteAccount }}
    >
      {children}
      {loadFailed && (
        <div
          role="alert"
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-card bg-surface p-4 shadow-card ring-1 ring-line"
        >
          <p className="min-w-0 flex-1 text-sm font-semibold">{t("sync.loadFailed")}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="h-9 shrink-0 rounded-full bg-lime px-4 text-xs font-bold text-on-lime"
          >
            {t("sync.retry")}
          </button>
        </div>
      )}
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
