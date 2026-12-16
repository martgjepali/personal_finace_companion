"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Hourglass, LoaderCircle, LogOut, RefreshCw, Trash2 } from "lucide-react";
import { AuthTopBar } from "@/components/auth/auth-top-bar";

const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const POLL_MS = 30_000;

type Check = "idle" | "checking" | "notYet";

const call = (path: string, method = "GET") =>
  fetch(path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    // State-changing calls send JSON, which the server's CSRF check expects.
    headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
  });

/** Signed in, but not let in yet: wait here, checking now and then, until an admin approves. */
export function WaitingView() {
  const { t } = useTranslation();
  const [email, setEmail] = useState<string | null>(null);
  const [check, setCheck] = useState<Check>("idle");
  const [armed, setArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const notYetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Ask the server. Approved → into the app; signed out → sign in. Returns true if still waiting. */
  const poll = useCallback(async (shown: boolean) => {
    if (shown) setCheck("checking");
    const res = await call("/api/me").catch(() => null);
    if (res?.status === 401) return void location.replace("/login");
    if (res?.ok) {
      const me = (await res.json()) as { email: string; status: string };
      if (me.status === "approved") return void location.replace("/");
      setEmail(me.email);
    }
    if (shown) {
      setCheck("notYet");
      clearTimeout(notYetTimer.current);
      notYetTimer.current = setTimeout(() => setCheck("idle"), 4000);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void poll(false);
    const id = setInterval(() => document.visibilityState === "visible" && void poll(false), POLL_MS);
    const onShow = () => document.visibilityState === "visible" && void poll(false);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
      clearTimeout(notYetTimer.current);
    };
  }, [poll]);

  async function signOut() {
    await call("/api/auth/logout", "POST").catch(() => {});
    location.replace("/login");
  }

  async function remove() {
    // Two taps: the first arms the button, the second deletes.
    if (!armed) return setArmed(true);
    setDeleting(true);
    setDeleteFailed(false);
    const res = await call("/api/account", "DELETE").catch(() => null);
    if (res?.ok) return void location.replace("/register");
    setDeleting(false);
    setArmed(false);
    setDeleteFailed(true);
  }

  return (
    <div className="flex min-h-dvh flex-col px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
      <AuthTopBar />

      <div className="mx-auto mt-10 w-full max-w-md sm:mt-16">
        <section aria-labelledby="waiting-title" className="rounded-card bg-surface p-6 shadow-card sm:p-7">
          <span className="relative grid size-14 place-items-center rounded-2xl bg-lime text-on-lime" aria-hidden>
            <Hourglass className="size-6 motion-safe:animate-[hourglass_2.4s_ease-in-out_infinite]" strokeWidth={2} />
          </span>
          <h1 id="waiting-title" className="mt-5 text-[1.6rem] font-bold leading-tight tracking-[-0.03em]">
            {t("waiting.title")}
          </h1>
          <p className="mt-2 text-[0.95rem] leading-relaxed text-text-2">{t("waiting.body")}</p>
          <p className="mt-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-text-2">
            {t("waiting.signedInAs")} <span className="break-all font-semibold text-text">{email ?? "…"}</span>
          </p>

          <button
            type="button"
            onClick={() => void poll(true)}
            disabled={check === "checking"}
            className={`mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-lime text-sm font-bold text-on-lime disabled:opacity-70 ${press}`}
          >
            {check === "checking" ? (
              <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-4" aria-hidden />
            )}
            {t(check === "checking" ? "waiting.checking" : "waiting.check")}
          </button>
          <p aria-live="polite" className="mt-2 min-h-5 text-center text-xs font-semibold text-text-2">
            {check === "notYet" ? t("waiting.stillWaiting") : ""}
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => void signOut()}
              className={`inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-bold hover:bg-surface-3 ${press}`}
            >
              <LogOut className="size-4" aria-hidden /> {t("waiting.signOut")}
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              onBlur={() => !deleting && setArmed(false)}
              disabled={deleting}
              className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-bold text-coral disabled:opacity-70 ${
                armed ? "bg-coral text-white" : "hover:bg-coral/10"
              } ${press}`}
            >
              {deleting ? (
                <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-4" aria-hidden />
              )}
              {t(armed ? "waiting.deleteConfirm" : "waiting.delete")}
            </button>
          </div>
          {deleteFailed && (
            <p role="alert" className="mt-3 text-sm font-semibold text-coral">
              {t("waiting.deleteFailed")}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
