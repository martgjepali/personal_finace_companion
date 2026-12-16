"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, Eye, EyeOff, Landmark, Languages, LoaderCircle, Lock, ShieldCheck } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { ThemeButton } from "@/components/theme-button";
import { emailSchema, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth-schema";

const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const control =
  "h-12 w-full rounded-xl bg-surface-2 px-3.5 text-[0.95rem] font-semibold outline-none placeholder:font-medium placeholder:text-text-3 focus:ring-2 focus:ring-lime-ink";

type Mode = "login" | "register";
type ServerError = "wrong" | "taken" | "tooMany" | "invalid" | "network" | "server";

/** Where to go after signing in: only a path on this site, never another site (no open redirects). */
function nextPath(): string {
  const next = new URLSearchParams(location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export function AuthForm({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const { lang, setLang } = usePrefs();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<ServerError | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const ids = { email: useId(), password: useId(), confirm: useId(), rules: useId(), error: useId() };
  const register = mode === "register";

  const emailOk = emailSchema.safeParse(email).success;
  const longEnough = password.length >= PASSWORD_MIN;
  const errors = {
    email: !email.trim() ? t("auth.errEmailEmpty") : !emailOk ? t("auth.errEmail") : null,
    password: !password ? t("auth.errPasswordEmpty") : register && !longEnough ? t("auth.errPasswordShort", { count: PASSWORD_MIN }) : null,
    confirm: register && confirm !== password ? t("auth.errConfirm") : null,
  };
  const shown = (e: string | null) => (tried ? e : null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    setServerError(null);
    if (Object.values(errors).some(Boolean)) {
      // Take the person to the first field that needs fixing.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (res.ok) {
        // A full load, so the app starts fresh with this account's wallet.
        location.assign(nextPath());
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      const code = (["wrong", "taken", "tooMany", "invalid"] as const).find((c) => c === body.error) ?? "server";
      setServerError(code);
      if (code === "wrong") setPassword("");
    } catch {
      setServerError("network");
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-dvh flex-col px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
      {/* Top bar: brand, language, theme */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-lime text-on-lime">
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 17c3-1 4-6 7-6s3 4 6 4 3-6 5-8" />
              <circle cx="10" cy="11" r="1.4" fill="currentColor" />
            </svg>
          </span>
          <span className="text-sm font-bold leading-tight">
            Finance
            <br />
            Companion
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "sq" : "en")}
            className={`flex h-10 items-center gap-1 rounded-full bg-surface px-3 text-sm font-bold shadow-card hover:bg-surface-2 ${press}`}
            aria-label={`${t("lang.label")}: ${lang === "en" ? "Shqip" : "English"}`}
          >
            <Languages className="size-4 text-sky" strokeWidth={2} aria-hidden />
            {lang === "en" ? "SQ" : "EN"}
          </button>
          <ThemeButton />
        </span>
      </div>

      <div className="mx-auto mt-10 w-full max-w-md sm:mt-16">
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em] sm:text-3xl">
          {t(register ? "auth.registerTitle" : "auth.loginTitle")}
        </h1>
        <p className="mt-1.5 text-sm font-medium text-text-2">{t(register ? "auth.registerSub" : "auth.loginSub")}</p>

        <form
          ref={form}
          onSubmit={submit}
          noValidate
          className="mt-7 grid gap-5 rounded-card bg-surface p-5 shadow-card sm:p-6"
          aria-describedby={serverError ? ids.error : undefined}
        >
          {serverError && (
            <div
              id={ids.error}
              role="alert"
              className="rounded-2xl bg-coral/12 px-4 py-3 text-sm font-semibold text-text ring-1 ring-coral/40"
            >
              {t(`auth.server.${serverError}`)}
              {serverError === "taken" && (
                <>
                  {" "}
                  <Link href="/login" className="underline underline-offset-2">
                    {t("auth.signInInstead")}
                  </Link>
                </>
              )}
            </div>
          )}

          <div>
            <label htmlFor={ids.email} className="text-sm font-semibold">
              {t("auth.email")}
            </label>
            <input
              id={ids.email}
              type="email"
              inputMode="email"
              autoComplete={register ? "email" : "username"}
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!shown(errors.email)}
              aria-describedby={shown(errors.email) ? `${ids.email}-e` : undefined}
              placeholder="you@example.com"
              className={`mt-1.5 ${control} ${shown(errors.email) ? "ring-2 ring-coral" : ""}`}
            />
            {shown(errors.email) && (
              <p id={`${ids.email}-e`} className="mt-1.5 text-xs font-semibold text-coral">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor={ids.password} className="text-sm font-semibold">
              {t("auth.password")}
            </label>
            <div className="relative mt-1.5">
              <input
                id={ids.password}
                type={show ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                maxLength={PASSWORD_MAX}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!shown(errors.password)}
                aria-describedby={
                  [register ? ids.rules : "", shown(errors.password) ? `${ids.password}-e` : ""].filter(Boolean).join(" ") || undefined
                }
                className={`${control} pr-12 ${shown(errors.password) ? "ring-2 ring-coral" : ""}`}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={t(show ? "auth.hidePassword" : "auth.showPassword")}
                aria-pressed={show}
                className="absolute right-1 top-1 grid size-10 place-items-center rounded-lg text-text-2 hover:text-text"
              >
                {show ? <EyeOff className="size-[1.1rem]" aria-hidden /> : <Eye className="size-[1.1rem]" aria-hidden />}
              </button>
            </div>
            {register && (
              <p
                id={ids.rules}
                className={`mt-1.5 flex items-center gap-1.5 text-xs font-semibold ${longEnough ? "text-text" : "text-text-2"}`}
              >
                <span
                  className={`grid size-4 place-items-center rounded-full ${longEnough ? "bg-lime text-on-lime" : "bg-surface-2"}`}
                  aria-hidden
                >
                  {longEnough && <Check className="size-3" strokeWidth={3} />}
                </span>
                {t("auth.rule", { count: PASSWORD_MIN })}
              </p>
            )}
            {shown(errors.password) && (
              <p id={`${ids.password}-e`} className="mt-1.5 text-xs font-semibold text-coral">
                {errors.password}
              </p>
            )}
          </div>

          {register && (
            <div>
              <label htmlFor={ids.confirm} className="text-sm font-semibold">
                {t("auth.confirm")}
              </label>
              <input
                id={ids.confirm}
                type={show ? "text" : "password"}
                autoComplete="new-password"
                maxLength={PASSWORD_MAX}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                aria-invalid={!!shown(errors.confirm)}
                aria-describedby={shown(errors.confirm) ? `${ids.confirm}-e` : undefined}
                className={`mt-1.5 ${control} ${shown(errors.confirm) ? "ring-2 ring-coral" : ""}`}
              />
              {shown(errors.confirm) && (
                <p id={`${ids.confirm}-e`} className="mt-1.5 text-xs font-semibold text-coral">
                  {errors.confirm}
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`mt-1 flex h-12 items-center justify-center gap-2 rounded-full bg-lime text-sm font-bold text-on-lime disabled:opacity-70 ${press}`}
          >
            {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden /> : null}
            {t(busy ? "auth.working" : register ? "auth.registerCta" : "auth.loginCta")}
            {!busy && <ArrowRight className="size-4" aria-hidden />}
          </button>
        </form>

        <p className="mt-5 text-center text-sm font-medium text-text-2">
          {t(register ? "auth.haveAccount" : "auth.noAccount")}{" "}
          <Link href={register ? "/login" : "/register"} className="font-bold text-text underline underline-offset-2">
            {t(register ? "auth.toLogin" : "auth.toRegister")}
          </Link>
        </p>

        {/* What we do and don't do with their data: short, icon-first. */}
        <ul className="mt-10 grid gap-3 text-xs font-medium leading-snug text-text-2">
          <li className="flex items-start gap-2.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-mint" aria-hidden />
            {t("auth.promiseEncrypted")}
          </li>
          <li className="flex items-start gap-2.5">
            <Landmark className="mt-0.5 size-4 shrink-0 text-sky" aria-hidden />
            {t("auth.promiseNoBank")}
          </li>
          <li className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-peri" aria-hidden />
            {t("auth.promiseDelete")}
          </li>
        </ul>
      </div>
    </div>
  );
}
