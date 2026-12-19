"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import {
  Bell,
  BellRing,
  Mail,
  Send,
  Smartphone,
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  Globe2,
  KeyRound,
  LoaderCircle,
  LogOut,
  Palette,
  ShieldCheck,
  Trash2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { usePrefs } from "@/components/providers";
import { Segmented } from "@/components/map/segmented";
import { fmtDay } from "@/components/map/format";
import { useLabel, useLedger } from "@/components/ledger-store";
import { setRate } from "@/lib/edit";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth-schema";
import { REMINDER_LEAD, type ReminderPrefs } from "@/lib/reminders";
import { formatMoney, localeTag, money } from "@/lib/money";
import type { ThemePref } from "@/lib/theme";
import {
  clearLocalData,
  exportRows,
  LEAD_DAYS,
  NOTIFY_STORAGE_KEY,
  readNotify,
  toCsv,
  toJson,
  TZ_STORAGE_KEY,
  zoneChoices,
  zoneCity,
  zoneOffset,
  type NotifyPrefs,
} from "@/lib/settings";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

interface Local {
  now: Date;
  device: string;
  tz: string;
  notify: NotifyPrefs;
}

export function SettingsView() {
  const [local, setLocal] = useState<Local | null>(null);
  // Device clock, zone and stored choices are only known in the browser, so they load after mount.
  useEffect(() => {
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const stored = localStorage.getItem(TZ_STORAGE_KEY);
    const zones = zoneChoices(device);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocal({
      now: new Date(),
      device,
      tz: stored && zones.includes(stored) ? stored : device,
      notify: readNotify(localStorage.getItem(NOTIFY_STORAGE_KEY)),
    });
  }, []);
  const { ledger } = useLedger();
  if (!local || !ledger) return <Skeleton />;
  return <Settings initial={local} />;
}

function Settings({ initial }: { initial: Local }) {
  const { t } = useTranslation();
  const { lang, setLang, currency, setCurrency, theme, setTheme } = usePrefs();
  const [tz, setTz] = useState(initial.tz);
  const [notify, setNotify] = useState(initial.notify);
  const [announce, setAnnounce] = useState("");
  const [deleted, setDeleted] = useState<number | null>(null);
  const { now, device } = initial;
  const { ledger: stored, source, update, startFresh, loadSample, email, role, signOut, deleteAccount } = useLedger();
  const [deleteFailed, setDeleteFailed] = useState<"lastAdmin" | "failed" | null>(null);
  const ledger = stored!;
  const label = useLabel();
  const [rateText, setRateText] = useState<string | null>(null);
  const [confirmFresh, setConfirmFresh] = useState(false);
  const hasData = ledger.accounts.length + ledger.flows.length + ledger.debts.length + ledger.received.length > 0;
  const zones = zoneChoices(device);
  const rate = ledger.rates[0];

  function changeTz(next: string) {
    setTz(next);
    localStorage.setItem(TZ_STORAGE_KEY, next);
  }
  function changeNotify(patch: Partial<NotifyPrefs>, message?: string) {
    const next = { ...notify, ...patch };
    setNotify(next);
    localStorage.setItem(NOTIFY_STORAGE_KEY, JSON.stringify(next));
    if (message) setAnnounce(message);
  }

  function download(kind: "csv" | "json") {
    const resolve = (l: string) => label(l);
    const file = `finance-companion-${ledger.today}.${kind}`;
    const body =
      kind === "csv"
        ? toCsv(exportRows(ledger, resolve), t("settings.csvHeader").split(",") as [string, string, string, string, string])
        : toJson(ledger, resolve, new Date().toISOString());
    const url = URL.createObjectURL(new Blob([body], { type: kind === "csv" ? "text/csv;charset=utf-8" : "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setAnnounce(t("settings.exported", { file }));
  }

  async function wipe() {
    setDeleteFailed(null);
    // The account and its wallet go first, on the server; only then is this device cleared.
    const result = await deleteAccount();
    if (result !== "ok") {
      setDeleteFailed(result);
      return;
    }
    // Reset live preferences first (their setters write storage), then clear every saved key.
    setTheme("system");
    setCurrency("ALL");
    const count = clearLocalData(localStorage);
    setTz(device);
    setNotify(readNotify(null));
    setDeleted(count);
  }

  const sample = `${formatMoney(money(123_456, "EUR"), lang)} · ${fmtDay(ledger.today, lang, { day: "numeric", month: "long", year: "numeric" })}`;
  const zoneLabel = (z: string) =>
    z === device ? t("settings.tzDevice", { city: zoneCity(z), offset: zoneOffset(z, now) }) : `${zoneCity(z)} (${zoneOffset(z, now)})`;
  // Subscription renewals have their own block below (they can also come as notifications or email).
  const toggles: { key: "bills" | "checkIn" | "weekly" }[] = [{ key: "bills" }, { key: "checkIn" }, { key: "weekly" }];

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header>
        <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("settings.title")}</h1>
        <p className="mt-0.5 text-sm font-semibold text-text-2">{t("settings.sub")}</p>
      </header>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {deleted !== null ? (
        <section
          className={`${card} mt-5 max-w-xl p-6 outline-none`}
          aria-labelledby="deleted-title"
          tabIndex={-1}
          ref={(el) => el?.focus()}
        >
          <span className="hue-mint icon-dot grid size-12 place-items-center rounded-full" aria-hidden>
            <Trash2 className="size-5" strokeWidth={1.9} />
          </span>
          <h2 id="deleted-title" className="mt-4 text-lg font-bold leading-snug tracking-[-0.02em]">
            {t("settings.deleted")}
          </h2>
          <p className="mt-1.5 text-sm text-text-2">{t("settings.deletedBody", { count: deleted })}</p>
          {/* The session is gone, so this is a full page load to the sign-up form. */}
          <a
            href="/register"
            className={`mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
          >
            <UserPlus className="size-4" aria-hidden /> {t("settings.newAccount")}
          </a>
        </section>
      ) : (
        <div className="mt-5 grid gap-4 xl:grid-cols-2 xl:items-start xl:gap-6">
          <div className="grid min-w-0 gap-4">
            {/* Money */}
            <Section id="money" icon={<Wallet />} hue="lime" title={t("settings.money")}>
              <Row label={t("settings.currency")} hint={t("settings.currencyHint")}>
                <Segmented
                  label={t("settings.currency")}
                  value={currency}
                  onChange={setCurrency}
                  options={[
                    { value: "ALL", label: "L · ALL" },
                    { value: "EUR", label: "€ · EUR" },
                  ]}
                />
              </Row>
              {rate && (
                <RateRow
                  text={rateText}
                  shown={t("settings.rate", {
                    rate: new Intl.NumberFormat(localeTag(lang), { minimumFractionDigits: 2 }).format(rate.rateMicros / 1_000_000),
                    date: fmtDay(rate.effectiveDate, lang),
                  })}
                  current={rate.rateMicros}
                  onOpen={() => setRateText(String(rate.rateMicros / 1_000_000))}
                  onChange={setRateText}
                  onCancel={() => setRateText(null)}
                  onSave={(micros) => {
                    update((l) => setRate(l, micros, ledger.today), t("settings.rateSaved"));
                    setRateText(null);
                  }}
                />
              )}
            </Section>

            {/* Language and region */}
            <Section id="region" icon={<Globe2 />} hue="sky" title={t("settings.region")}>
              <Row label={t("settings.language")} hint={t("settings.sample", { sample })}>
                <Segmented
                  label={t("settings.language")}
                  value={lang}
                  onChange={setLang}
                  options={[
                    { value: "en", label: "English" },
                    { value: "sq", label: "Shqip" },
                  ]}
                />
              </Row>
              <ZoneRow value={tz} zones={zones} label={zoneLabel} onChange={changeTz} />
            </Section>

            {/* Appearance */}
            <Section id="look" icon={<Palette />} hue="peri" title={t("settings.appearance")}>
              <Row label={t("settings.theme")}>
                <Segmented<ThemePref>
                  label={t("settings.theme")}
                  value={theme}
                  onChange={setTheme}
                  options={(["system", "light", "dark"] as const).map((v) => ({ value: v, label: t(`theme.${v}`) }))}
                />
              </Row>
            </Section>
          </div>

          <div className="grid min-w-0 gap-4">
            {/* Reminders */}
            <Section id="notify" icon={<Bell />} hue="apricot" title={t("settings.notify")} hint={t("settings.notifyHint")}>
              {toggles.map(({ key }) => (
                <div key={key}>
                  <Toggle
                    label={t(`settings.${key}`)}
                    hint={t(`settings.${key}Hint`)}
                    checked={notify[key]}
                    onChange={(v) => changeNotify({ [key]: v }, t(v ? "settings.on" : "settings.off", { name: t(`settings.${key}`) }))}
                  />
                  {key === "bills" && notify.bills && (
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pb-4 pl-[4.25rem] sm:px-6 sm:pl-[4.5rem]">
                      <span className="text-[0.8rem] font-semibold text-text-2">{t("settings.lead")}</span>
                      <Segmented
                        size="sm"
                        label={t("settings.lead")}
                        value={notify.billsLead}
                        onChange={(v) => changeNotify({ billsLead: v })}
                        options={LEAD_DAYS.map((d) => ({ value: d, label: t("settings.leadOpt", { count: d }) }))}
                      />
                    </div>
                  )}
                </div>
              ))}
              <RenewalReminders tz={tz} lang={lang} onAnnounce={setAnnounce} />
            </Section>

            {/* Whose wallet this is */}
            <Section
              id="wallet"
              icon={<Wallet />}
              hue="apricot"
              title={t("settings.wallet")}
              hint={t(source === "sample" ? "settings.walletSample" : "settings.walletOwn")}
            >
              <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 sm:px-6">
                {source === "sample" ? (
                  confirmFresh ? (
                    <>
                      <p className="w-full text-sm font-semibold">{t("settings.freshConfirm")}</p>
                      <button
                        type="button"
                        onClick={() => {
                          startFresh();
                          setConfirmFresh(false);
                          setAnnounce(t("settings.freshDone"));
                        }}
                        className={`h-10 rounded-full bg-lime px-4 text-sm font-bold text-on-lime ${press}`}
                      >
                        {t("settings.freshYes")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmFresh(false)}
                        className={`h-10 rounded-full bg-surface-2 px-4 text-sm font-bold ${press}`}
                      >
                        {t("settings.cancel")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmFresh(true)}
                      className={`h-10 rounded-full bg-lime px-4 text-sm font-bold text-on-lime ${press}`}
                    >
                      {t("settings.fresh")}
                    </button>
                  )
                ) : (
                  !hasData && (
                    <button
                      type="button"
                      onClick={loadSample}
                      className={`h-10 rounded-full bg-surface-2 px-4 text-sm font-bold hover:bg-surface-3 ${press}`}
                    >
                      {t("settings.loadSample")}
                    </button>
                  )
                )}
              </div>
            </Section>

            {/* Your data */}
            <Section id="data" icon={<Download />} hue="mint" title={t("settings.data")} hint={t("settings.dataHint")}>
              <ExportButton
                icon={<FileSpreadsheet />}
                title={t("settings.csv")}
                hint={t("settings.csvHint")}
                onClick={() => download("csv")}
              />
              <ExportButton icon={<FileJson />} title={t("settings.json")} hint={t("settings.jsonHint")} onClick={() => download("json")} />
            </Section>

            {/* Signed in as */}
            <section aria-labelledby="account-title" className={`${card} p-5 sm:p-6`}>
              <h2 id="account-title" className="text-base font-bold tracking-[-0.01em]">
                {t("settings.account")}
              </h2>
              <p className="mt-1 text-sm text-text-2">
                {t("settings.signedInAs")} <span className="break-all font-semibold text-text">{email ?? "…"}</span>
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className={`inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-bold hover:bg-surface-3 ${press}`}
                >
                  <LogOut className="size-4" aria-hidden /> {t("settings.signOut")}
                </button>
                {role === "admin" && (
                  <Link
                    href="/admin"
                    className={`inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-bold hover:bg-surface-3 ${press}`}
                  >
                    <ShieldCheck className="size-4 text-peri" aria-hidden /> {t("nav.admin")}
                  </Link>
                )}
              </div>
            </section>

            {/* Password */}
            <ChangePassword />

            {/* Delete */}
            <DeleteAccount onConfirm={() => void wipe()} />
            {deleteFailed && (
              <p role="alert" className="text-sm font-semibold text-coral">
                {t(deleteFailed === "lastAdmin" ? "settings.lastAdmin" : "settings.deleteFailed")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The exchange rate, and a small form to enter today's. */
function RateRow({
  text,
  shown,
  current,
  onOpen,
  onChange,
  onCancel,
  onSave,
}: {
  text: string | null;
  shown: string;
  current: number;
  onOpen: () => void;
  onChange: (v: string) => void;
  onCancel: () => void;
  onSave: (micros: number) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const m = text?.trim().match(/^(\d{1,4})(?:[.,](\d{1,4}))?$/);
  const micros = m ? Number(m[1]) * 1_000_000 + Number((m[2] ?? "").padEnd(6, "0")) : null;
  const bad = text !== null && text.trim() !== "" && (!micros || micros <= 0);
  if (text === null) {
    return (
      <div className="flex items-center justify-between gap-3 border-t border-line py-2 pl-5 pr-3 sm:pl-6">
        <p className="num text-xs text-text-2">{shown}</p>
        <button
          type="button"
          onClick={onOpen}
          className={`h-9 shrink-0 rounded-full px-3 text-xs font-bold text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
        >
          {t("settings.rateUpdate")}
        </button>
      </div>
    );
  }
  return (
    <form
      className="border-t border-line px-5 py-4 sm:px-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (micros && micros > 0) onSave(micros);
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {t("settings.rateLabel")}
      </label>
      <p className="mt-0.5 text-xs text-text-2">{t("settings.rateHint")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="num text-sm font-bold">1 EUR =</span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          aria-invalid={bad}
          placeholder={String(current / 1_000_000)}
          className={`num h-10 w-28 rounded-xl bg-surface-2 px-3 text-sm font-bold outline-none focus:ring-2 focus:ring-lime-ink ${bad ? "ring-2 ring-coral" : ""}`}
        />
        <span className="num text-sm font-bold">L</span>
        <button type="submit" className={`h-10 rounded-full bg-lime px-4 text-xs font-bold text-on-lime ${press}`}>
          {t("form.save")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={`h-10 rounded-full px-3 text-xs font-bold text-text-2 hover:text-text ${press}`}
        >
          {t("form.cancel")}
        </button>
      </div>
    </form>
  );
}

function Section({
  id,
  icon,
  hue,
  title,
  hint,
  children,
}: {
  id: string;
  icon: ReactNode;
  hue: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`${card} scroll-mt-6 overflow-hidden`}>
      <div className="flex items-center gap-3 px-5 pt-5 sm:px-6">
        <span className={`hue-${hue} icon-dot grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4`} aria-hidden>
          {icon}
        </span>
        <h2 id={`${id}-title`} className="text-base font-bold tracking-[-0.01em]">
          {title}
        </h2>
      </div>
      {hint && <p className="px-5 pt-1.5 pl-[4.25rem] text-xs leading-snug text-text-2 sm:px-6 sm:pl-[4.5rem]">{hint}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-line px-5 py-4 first:border-t-0 sm:px-6">
      <div className="min-w-0 flex-[1_1_12rem]">
        <div className="text-sm font-semibold">{label}</div>
        {hint && <p className="mt-0.5 text-xs leading-snug text-text-2">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ZoneRow({
  value,
  zones,
  label,
  onChange,
}: {
  value: string;
  zones: string[];
  label: (z: string) => string;
  onChange: (z: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="border-t border-line px-5 py-4 sm:px-6">
      <label htmlFor={id} className="text-sm font-semibold">
        {t("settings.tz")}
      </label>
      <p id={`${id}-hint`} className="mt-0.5 text-xs leading-snug text-text-2">
        {t("settings.tzHint")}
      </p>
      <div className="relative mt-2.5">
        <select
          id={id}
          value={value}
          aria-describedby={`${id}-hint`}
          onChange={(e) => onChange(e.target.value)}
          className="num h-11 w-full appearance-none rounded-xl bg-surface-2 pl-3.5 pr-10 text-sm font-semibold"
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {label(z)}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-2" aria-hidden />
      </div>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3 border-t border-line px-5 py-3.5 first:border-t-0 sm:px-6">
      <div className="min-w-0 flex-1 pl-11">
        <div id={`${id}-l`} className="text-sm font-semibold">
          {label}
        </div>
        <p id={`${id}-h`} className="mt-0.5 text-xs leading-snug text-text-2">
          {hint}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={`${id}-h`}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-[3.25rem] shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-lime" : "bg-surface-3"}`}
      >
        <span
          className={`absolute top-1 left-1 size-6 rounded-full shadow-card transition-transform duration-200 ease-out motion-reduce:transition-none ${
            checked ? "translate-x-5 bg-on-lime" : "bg-surface"
          }`}
          aria-hidden
        />
      </button>
    </div>
  );
}

function ExportButton({ icon, title, hint, onClick }: { icon: ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-t border-line px-5 py-3.5 text-left first:border-t-0 hover:bg-surface-2 sm:px-6"
    >
      <span className="grid size-8 shrink-0 place-items-center text-text-2 [&>svg]:size-[1.15rem]" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs leading-snug text-text-2">{hint}</span>
      </span>
      <Download className="size-4 shrink-0 text-text-2" aria-hidden />
    </button>
  );
}

function DeleteAccount({ onConfirm }: { onConfirm: () => void }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState("");
  const word = t("settings.confirmWord");
  const ok = typed.trim().toLocaleUpperCase() === word;
  const inputId = useId();

  function open() {
    setTyped("");
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
  }

  return (
    <section aria-labelledby="danger-title" className={`${card} p-5 sm:p-6`}>
      <h2 id="danger-title" className="text-base font-bold tracking-[-0.01em]">
        {t("settings.danger")}
      </h2>
      <p className="mt-1 text-xs leading-snug text-text-2">{t("settings.dangerHint")}</p>
      <button
        ref={opener}
        type="button"
        onClick={open}
        className={`mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-coral/50 px-4 text-sm font-bold text-coral hover:bg-coral/10 ${press}`}
      >
        <Trash2 className="size-4" aria-hidden /> {t("settings.deleteBtn")}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="del-title"
        aria-describedby="del-body"
        onClose={() => opener.current?.focus()}
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card bg-surface p-0 text-text shadow-card backdrop:bg-black/50"
      >
        <form
          method="dialog"
          className="p-6"
          onSubmit={(e) => {
            if (!ok) {
              e.preventDefault();
              return;
            }
            onConfirm();
          }}
        >
          <span className="hue-coral icon-dot grid size-11 place-items-center rounded-full" aria-hidden>
            <Trash2 className="size-5" strokeWidth={1.9} />
          </span>
          <h2 id="del-title" className="mt-4 text-lg font-bold tracking-[-0.02em]">
            {t("settings.dialogTitle")}
          </h2>
          <p id="del-body" className="mt-1.5 text-sm leading-snug text-text-2">
            {t("settings.dialogBody")}
          </p>
          <ul className="mt-3 grid gap-1 text-sm">
            {[1, 2, 3].map((n) => (
              <li key={n} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-coral" aria-hidden />
                {t(`settings.dialogList${n}`)}
              </li>
            ))}
          </ul>
          <label htmlFor={inputId} className="mt-5 block text-sm font-semibold">
            {t("settings.confirmLabel", { word })}
          </label>
          <input
            id={inputId}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="mt-2 h-11 w-full rounded-xl bg-surface-2 px-3.5 text-sm font-semibold tracking-wide"
          />
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={close}
              className={`h-11 rounded-full bg-surface-2 px-5 text-sm font-bold hover:bg-surface-3 ${press}`}
            >
              {t("settings.cancel")}
            </button>
            <button
              type="submit"
              disabled={!ok}
              className={`h-11 rounded-full bg-coral px-5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40 ${press}`}
            >
              {t("settings.confirm")}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8" aria-hidden>
      <div className="h-8 w-40 rounded-lg bg-surface-2" />
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${card} h-44`} />
        ))}
      </div>
    </div>
  );
}

/** Change your own password: current one, then the new one twice. Other devices are signed out. */
function ChangePassword() {
  const { t } = useTranslation();
  const { mustChangePassword, passwordChanged } = useLedger();
  const id = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "done" | "wrongPassword" | "samePassword" | "tooMany" | "failed">("idle");
  // Settings loads after the page, so the browser can't jump to "#password" by itself.
  useEffect(() => {
    if (location.hash === "#password") document.getElementById("password")?.scrollIntoView({ block: "start" });
  }, []);
  const tooShort = next.length > 0 && next.length < PASSWORD_MIN;
  const mismatch = again.length > 0 && again !== next;
  const ready = current.length > 0 && next.length >= PASSWORD_MIN && again === next;
  const field =
    "mt-1.5 h-12 w-full rounded-2xl bg-surface-2 px-4 text-[0.95rem] outline-none focus-visible:ring-2 focus-visible:ring-lime-ink aria-invalid:ring-2 aria-invalid:ring-coral";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || state === "saving") return;
    setState("saving");
    const res = await fetch("/api/account/password", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current, next }),
    }).catch(() => null);
    if (res?.ok) {
      setCurrent("");
      setNext("");
      setAgain("");
      setState("done");
      passwordChanged();
      return;
    }
    const code = res ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error : null;
    setState(code === "wrongPassword" || code === "samePassword" || code === "tooMany" ? code : "failed");
  }

  return (
    <Section
      id="password"
      icon={<KeyRound />}
      hue={mustChangePassword ? "apricot" : "peri"}
      title={t("settings.password.title")}
      hint={t(mustChangePassword ? "settings.password.hintTemporary" : "settings.password.hint")}
    >
      <form onSubmit={(e) => void save(e)} className="grid gap-4 px-5 pb-5 pt-2 sm:grid-cols-2 sm:px-6">
        {/* Lets password managers save the new password against the right account. */}
        <input type="text" name="username" autoComplete="username" value="" readOnly hidden />
        <label className="block text-sm font-semibold sm:col-span-2" htmlFor={`${id}-c`}>
          {t(mustChangePassword ? "settings.password.temporary" : "settings.password.current")}
          <input
            id={`${id}-c`}
            type={show ? "text" : "password"}
            autoComplete="current-password"
            maxLength={PASSWORD_MAX}
            value={current}
            onChange={(e) => {
              setCurrent(e.target.value);
              if (state !== "saving") setState("idle");
            }}
            aria-invalid={state === "wrongPassword" || undefined}
            className={field}
          />
        </label>
        <label className="block text-sm font-semibold" htmlFor={`${id}-n`}>
          {t("settings.password.new")}
          <input
            id={`${id}-n`}
            type={show ? "text" : "password"}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            value={next}
            onChange={(e) => {
              setNext(e.target.value);
              if (state !== "saving") setState("idle");
            }}
            aria-invalid={tooShort || state === "samePassword" || undefined}
            aria-describedby={`${id}-nh`}
            className={field}
          />
          <span id={`${id}-nh`} className={`mt-1 block text-xs font-medium ${tooShort ? "text-coral" : "text-text-2"}`}>
            {t("settings.password.rule", { count: PASSWORD_MIN })}
          </span>
        </label>
        <label className="block text-sm font-semibold" htmlFor={`${id}-a`}>
          {t("settings.password.again")}
          <input
            id={`${id}-a`}
            type={show ? "text" : "password"}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            aria-invalid={mismatch || undefined}
            aria-describedby={mismatch ? `${id}-ae` : undefined}
            className={field}
          />
          {mismatch && (
            <span id={`${id}-ae`} className="mt-1 block text-xs font-medium text-coral">
              {t("settings.password.mismatch")}
            </span>
          )}
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={!ready || state === "saving"}
            className={`inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime disabled:opacity-50 ${press}`}
          >
            {state === "saving" ? (
              <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
            ) : (
              <KeyRound className="size-4" aria-hidden />
            )}
            {t("settings.password.save")}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-text-2">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-4 accent-lime-ink" />
            {t("settings.password.show")}
          </label>
          <p role="status" aria-live="polite" className={`text-sm font-semibold ${state === "done" ? "text-mint" : "text-coral"}`}>
            {state === "done" && t("settings.password.done")}
            {(state === "wrongPassword" || state === "samePassword" || state === "tooMany" || state === "failed") &&
              t(`settings.password.${state}`)}
          </p>
        </div>
      </form>
    </Section>
  );
}

type ReminderState = { prefs: ReminderPrefs; devices: number; push: { publicKey: string } | null; email: boolean };

/** Web Push needs the key as bytes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Subscription renewal reminders, kept on the server so they can arrive when the app is closed:
 * on/off, how early, notifications on this device, and email.
 */
function RenewalReminders({ tz, lang, onAnnounce }: { tz: string; lang: "en" | "sq"; onAnnounce: (m: string) => void }) {
  const { t } = useTranslation();
  const [state, setState] = useState<ReminderState | null>(null);
  const [here, setHere] = useState<"unsupported" | "needsInstall" | "denied" | "off" | "on">("off");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ key: string; bad?: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await fetch("/api/reminders", { credentials: "same-origin", cache: "no-store" }).catch(() => null);
      const body = res?.ok ? ((await res.json()) as ReminderState) : null;
      // Is this device already signed up?
      let status: typeof here = "off";
      const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        status = ios && !standalone ? "needsInstall" : "unsupported";
      } else if (Notification.permission === "denied") {
        status = "denied";
      } else {
        const reg = await navigator.serviceWorker.getRegistration("/");
        status = (await reg?.pushManager.getSubscription()) ? "on" : "off";
      }
      if (!live) return;
      setState(body);
      setHere(status);
    })();
    return () => {
      live = false;
    };
  }, []);

  async function save(patch: Partial<ReminderPrefs>) {
    if (!state) return null;
    // The calendar day and the words follow this device's zone and language.
    const prefs: ReminderPrefs = { ...state.prefs, ...patch, tz, lang };
    setState({ ...state, prefs });
    const res = await fetch("/api/reminders", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prefs),
    }).catch(() => null);
    if (!res?.ok) setNote({ key: "settings.remind.failed", bad: true });
    return res?.ok ? prefs : null;
  }

  async function turnOnHere() {
    if (!state?.push) return;
    setBusy(true);
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setHere(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg =
        (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(state.push.publicKey) }));
      const res = await fetch("/api/reminders/push", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { devices } = (await res.json()) as { devices: number };
      const prefs = await save({ push: true });
      if (prefs) setState((s) => (s ? { ...s, devices, prefs } : s));
      setHere("on");
      onAnnounce(t("settings.remind.pushOn"));
    } catch {
      setNote({ key: "settings.remind.failed", bad: true });
    } finally {
      setBusy(false);
    }
  }

  async function turnOffHere() {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      const res = await fetch("/api/reminders/push", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => null);
      await sub.unsubscribe().catch(() => {});
      if (res?.ok) {
        const { devices } = (await res.json()) as { devices: number };
        setState((s) => (s ? { ...s, devices } : s));
        if (devices === 0) await save({ push: false });
      }
    }
    setHere("off");
    setBusy(false);
    onAnnounce(t("settings.remind.pushOff"));
  }

  async function test() {
    setBusy(true);
    const res = await fetch("/api/reminders/test", { method: "POST", credentials: "same-origin" }).catch(() => null);
    const sent = res?.ok ? ((await res.json()) as { sent: number }).sent : 0;
    setNote(
      sent > 0
        ? { key: "settings.remind.testSent" }
        : { key: res?.status === 429 ? "settings.remind.tooMany" : "settings.remind.testFailed", bad: true },
    );
    setBusy(false);
  }

  if (!state) return null;
  const { prefs } = state;
  const row = "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pb-4 pl-[4.25rem] sm:px-6 sm:pl-[4.5rem]";
  const chip = `inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[0.8rem] font-bold disabled:opacity-60 ${press}`;

  return (
    <div>
      <Toggle
        label={t("settings.renewals")}
        hint={t("settings.renewalsHint")}
        checked={prefs.renewals}
        onChange={(v) => {
          void save({ renewals: v });
          onAnnounce(t(v ? "settings.on" : "settings.off", { name: t("settings.renewals") }));
        }}
      />
      {prefs.renewals && (
        <>
          <div className={row}>
            <span className="text-[0.8rem] font-semibold text-text-2">{t("settings.lead")}</span>
            <Segmented
              size="sm"
              label={t("settings.lead")}
              value={prefs.lead}
              onChange={(v) => void save({ lead: v })}
              options={REMINDER_LEAD.map((d) => ({ value: d, label: t("settings.leadOpt", { count: d }) }))}
            />
          </div>

          {/* Notifications on this device */}
          <div className={`${row} items-start`}>
            <span className="flex min-w-0 flex-1 items-start gap-2">
              <Smartphone className="mt-0.5 size-4 shrink-0 text-text-2" aria-hidden />
              <span>
                <span className="block text-[0.8rem] font-semibold">{t("settings.remind.push")}</span>
                <span className="block text-xs leading-snug text-text-2">
                  {!state.push ? t("settings.remind.pushUnavailable") : t(`settings.remind.here.${here}`, { count: state.devices })}
                </span>
              </span>
            </span>
            {state.push && here === "off" && (
              <button type="button" disabled={busy} onClick={() => void turnOnHere()} className={`${chip} bg-lime text-on-lime`}>
                <BellRing className="size-4" aria-hidden /> {t("settings.remind.turnOn")}
              </button>
            )}
            {state.push && here === "on" && (
              <span className="flex gap-1.5">
                <button type="button" disabled={busy} onClick={() => void test()} className={`${chip} bg-surface-2 hover:bg-surface-3`}>
                  <Send className="size-4" aria-hidden /> {t("settings.remind.test")}
                </button>
                <button type="button" disabled={busy} onClick={() => void turnOffHere()} className={`${chip} hover:bg-surface-2`}>
                  {t("settings.remind.turnOff")}
                </button>
              </span>
            )}
          </div>

          {/* Email */}
          <div className={`${row} items-start`}>
            <span className="flex min-w-0 flex-1 items-start gap-2">
              <Mail className="mt-0.5 size-4 shrink-0 text-text-2" aria-hidden />
              <span>
                <span className="block text-[0.8rem] font-semibold">{t("settings.remind.email")}</span>
                <span className="block text-xs leading-snug text-text-2">
                  {t(state.email ? "settings.remind.emailHint" : "settings.remind.emailUnavailable")}
                </span>
              </span>
            </span>
            {state.email && (
              <button
                type="button"
                role="switch"
                aria-checked={prefs.email}
                aria-label={t("settings.remind.email")}
                onClick={() => void save({ email: !prefs.email })}
                className={`relative h-8 w-[3.25rem] shrink-0 rounded-full transition-colors duration-200 ${prefs.email ? "bg-lime" : "bg-surface-3"}`}
              >
                <span
                  className={`absolute top-1 left-1 size-6 rounded-full shadow-card transition-transform duration-200 ease-out motion-reduce:transition-none ${
                    prefs.email ? "translate-x-5 bg-on-lime" : "bg-surface"
                  }`}
                  aria-hidden
                />
              </button>
            )}
          </div>
          {note && (
            <p role="status" className={`${row} pt-0 text-xs font-semibold ${note.bad ? "text-coral" : "text-mint"}`}>
              {t(note.key)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
