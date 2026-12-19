"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  KeyRound,
  LoaderCircle,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
} from "lucide-react";
import { usePrefs } from "@/components/providers";
import { Segmented } from "@/components/map/segmented";
import { fmtDay } from "@/components/map/format";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const ghost = `inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold ${press}`;

type Status = "pending" | "approved" | "disabled";
interface Member {
  id: string;
  email: string;
  role: "user" | "admin";
  status: Status;
  createdAt: string;
  approvedAt: string | null;
  lastLoginAt: string | null;
  aiInterestAt: string | null;
  walletSavedAt: string | null;
}
type Action = "approve" | "disable" | "enable" | "remove" | "reset";
type Filter = "all" | Status;
/** Actions that need a second look before they happen. */
type Confirm = { member: Member; kind: "decline" | "remove" | "disable" | "reset" };
/** A one-time password just issued, shown once. */
type Issued = { email: string; temporary: string };

const send = (path: string, method: string, body?: unknown) =>
  fetch(path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** "3 hours ago" for the last week, a plain date after that (own strings: some browsers lack Albanian). */
function useWhen() {
  const { lang } = usePrefs();
  const { t } = useTranslation();
  return useCallback(
    (iso: string) => {
      const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
      if (mins < 1) return t("admin.ago.now");
      if (mins < 60) return t("admin.ago.minute", { count: mins });
      if (mins < 24 * 60) return t("admin.ago.hour", { count: Math.floor(mins / 60) });
      if (mins < 7 * 24 * 60) return t("admin.ago.day", { count: Math.floor(mins / (24 * 60)) });
      return fmtDay(iso.slice(0, 10), lang, { day: "numeric", month: "short", year: "numeric" });
    },
    [lang, t],
  );
}

export function AdminView() {
  const { t } = useTranslation();
  const router = useRouter();
  const when = useWhen();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [notice, setNotice] = useState<{ id: number; text: string; bad?: boolean } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const noticeSeq = useRef(0);

  const load = useCallback(async () => {
    setLoadFailed(false);
    const res = await fetch("/api/admin/users", { cache: "no-store", credentials: "same-origin" }).catch(() => null);
    // Not an admin (or no longer one): this page doesn't exist for them.
    if (res?.status === 404) return router.replace("/");
    if (res?.status === 401) return location.replace("/login?next=%2Fadmin");
    if (!res?.ok) return setLoadFailed(true);
    const body = (await res.json()) as { me: string; users: Member[] };
    setMe(body.me);
    setMembers(body.users);
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      clearTimeout(noticeTimer.current);
    };
  }, [load]);

  function say(text: string, bad = false) {
    clearTimeout(noticeTimer.current);
    noticeSeq.current += 1;
    setNotice({ id: noticeSeq.current, text, bad });
    noticeTimer.current = setTimeout(() => setNotice(null), 4500);
  }

  async function act(member: Member, action: Action) {
    setBusy(member.id);
    const path = `/api/admin/users/${member.id}`;
    const res = await (
      action === "remove" ? send(path, "DELETE") : send(path, "PATCH", { action: action === "reset" ? "resetPassword" : action })
    ).catch(() => null);
    if (res?.ok && action === "reset") {
      const body = (await res.json()) as { temporary: string };
      setIssued({ email: member.email, temporary: body.temporary });
    } else if (res?.ok) {
      // Show the change at once; the list is then re-read from the server.
      setMembers((list) =>
        action === "remove"
          ? (list ?? []).filter((m) => m.id !== member.id)
          : (list ?? []).map((m) => (m.id === member.id ? { ...m, status: action === "disable" ? "disabled" : "approved" } : m)),
      );
      say(t(`admin.done.${action}`, { email: member.email }));
      void load();
    } else {
      say(t("admin.failed"), true);
    }
    setBusy(null);
  }

  const counts = useMemo(() => {
    const c = { all: 0, pending: 0, approved: 0, disabled: 0 };
    for (const m of members ?? []) {
      c.all++;
      c[m.status]++;
    }
    return c;
  }, [members]);

  const wantAi = (members ?? []).filter((m) => m.aiInterestAt).length;
  const waiting = (members ?? []).filter((m) => m.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const q = query.trim().toLowerCase();
  const shown = (members ?? []).filter((m) => (filter === "all" || m.status === filter) && (!q || m.email.includes(q)));

  return (
    <div className="mx-auto w-full max-w-[60rem] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("admin.title")}</h1>
          <p className="mt-0.5 text-sm font-semibold text-text-2">{t("admin.sub")}</p>
        </div>
        {members && (
          <p className="num text-sm font-semibold text-text-2">
            {t("admin.summary", { active: counts.approved, pending: counts.pending, disabled: counts.disabled })}
            {wantAi > 0 && <> · {t("admin.wantAi", { count: wantAi })}</>}
          </p>
        )}
      </header>

      {loadFailed && (
        <div role="alert" className={`${card} mt-6 flex flex-wrap items-center justify-between gap-3 p-5`}>
          <p className="text-sm font-semibold">{t("admin.loadFailed")}</p>
          <button type="button" onClick={() => void load()} className={`${ghost} bg-surface-2 hover:bg-surface-3`}>
            {t("admin.retry")}
          </button>
        </div>
      )}

      {!members && !loadFailed && (
        <div className="mt-6 grid gap-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${card} h-20 animate-pulse opacity-60`} />
          ))}
        </div>
      )}

      {members && (
        <>
          {/* Who is waiting: the reason this page exists, so it comes first. */}
          <section aria-labelledby="waiting-title" className="mt-6">
            <h2 id="waiting-title" className="flex items-center gap-2 text-base font-bold tracking-[-0.01em]">
              {t("admin.waitingTitle")}
              {waiting.length > 0 && (
                <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-lime px-1.5 text-xs font-bold text-on-lime">
                  {waiting.length}
                </span>
              )}
            </h2>
            {waiting.length === 0 ? (
              <p className={`${card} mt-3 flex items-center gap-3 p-5 text-sm text-text-2`}>
                <span className="hue-mint icon-dot grid size-9 shrink-0 place-items-center rounded-full" aria-hidden>
                  <Check className="size-4" strokeWidth={2.4} />
                </span>
                {t("admin.waitingNone")}
              </p>
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                <AnimatePresence initial={false}>
                  {waiting.map((m) => (
                    <motion.li
                      key={m.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className={`${card} p-5 ring-1 ring-lime-ink/25`}
                    >
                      <p className="break-all text-[0.95rem] font-bold">{m.email}</p>
                      <p className="mt-0.5 text-xs font-semibold text-text-2">{t("admin.joined", { date: when(m.createdAt) })}</p>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          disabled={busy === m.id}
                          onClick={() => void act(m, "approve")}
                          className={`${ghost} flex-1 justify-center bg-lime text-on-lime disabled:opacity-70`}
                        >
                          {busy === m.id ? (
                            <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
                          ) : (
                            <UserCheck className="size-4" aria-hidden />
                          )}
                          {t("admin.approve")}
                        </button>
                        <button
                          type="button"
                          disabled={busy === m.id}
                          onClick={() => setConfirm({ member: m, kind: "decline" })}
                          className={`${ghost} text-coral hover:bg-coral/10 disabled:opacity-70`}
                        >
                          <UserX className="size-4" aria-hidden />
                          {t("admin.decline")}
                        </button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </section>

          <section aria-labelledby="members-title" className="mt-9">
            <h2 id="members-title" className="text-base font-bold tracking-[-0.01em]">
              {t("admin.membersTitle")}
            </h2>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="-mx-1 overflow-x-auto px-1">
                <Segmented
                  size="sm"
                  label={t("admin.membersTitle")}
                  value={filter}
                  onChange={setFilter}
                  options={(["all", "approved", "pending", "disabled"] as const).map((f) => ({
                    value: f,
                    label: `${t(`admin.filter.${f}`)} ${counts[f]}`,
                  }))}
                />
              </div>
              <label className="relative block sm:w-64">
                <span className="sr-only">{t("admin.search")}</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-3" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("admin.search")}
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-10 w-full rounded-full bg-surface pl-10 pr-4 text-sm font-semibold shadow-card outline-none placeholder:font-medium placeholder:text-text-3 focus:ring-2 focus:ring-lime-ink"
                />
              </label>
            </div>

            {shown.length === 0 ? (
              <p className={`${card} mt-3 p-5 text-sm text-text-2`}>{t("admin.noMatch")}</p>
            ) : (
              <ul className={`${card} mt-3 divide-y divide-line overflow-hidden`}>
                {shown.map((m) => (
                  <MemberRow
                    key={m.id}
                    member={m}
                    self={m.id === me}
                    busy={busy === m.id}
                    when={when}
                    onAction={(action) =>
                      action === "remove" || action === "disable" || action === "reset"
                        ? setConfirm({
                            member: m,
                            kind: action === "remove" ? (m.status === "pending" ? "decline" : "remove") : action,
                          })
                        : void act(m, action)
                    }
                  />
                ))}
              </ul>
            )}
          </section>

          <p className="mt-6 flex items-start gap-2 text-xs font-medium leading-snug text-text-2">
            <Lock className="mt-px size-3.5 shrink-0 text-mint" aria-hidden />
            {t("admin.privacy")}
          </p>
        </>
      )}

      <ConfirmDialog
        confirm={confirm}
        onClose={() => setConfirm(null)}
        onConfirm={(c) => void act(c.member, c.kind === "disable" || c.kind === "reset" ? c.kind : "remove")}
      />
      <IssuedDialog issued={issued} onClose={() => setIssued(null)} />

      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-28 z-50 flex justify-center lg:bottom-8">
        <AnimatePresence>
          {notice && (
            <motion.p
              key={notice.id}
              initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className={`max-w-md rounded-full px-5 py-3 text-sm font-semibold shadow-card ${
                notice.bad ? "bg-coral text-white" : "bg-text text-bg"
              }`}
            >
              {notice.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const STATUS_HUE: Record<Status, string> = { approved: "hue-mint", pending: "hue-apricot", disabled: "hue-neutral" };

function MemberRow({
  member: m,
  self,
  busy,
  when,
  onAction,
}: {
  member: Member;
  self: boolean;
  busy: boolean;
  when: (iso: string) => string;
  onAction: (a: Action) => void;
}) {
  const { t } = useTranslation();
  const meta = [
    t("admin.joined", { date: when(m.createdAt) }),
    m.lastLoginAt ? t("admin.lastIn", { date: when(m.lastLoginAt) }) : null,
    m.walletSavedAt ? t("admin.walletSaved", { date: when(m.walletSavedAt) }) : t("admin.noWallet"),
  ].filter(Boolean);

  return (
    <li
      className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5 ${m.status === "disabled" ? "bg-surface-2/40" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`break-all text-sm font-bold ${m.status === "disabled" ? "text-text-2" : ""}`}>{m.email}</span>
          {self && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.7rem] font-bold">{t("admin.you")}</span>}
          {m.aiInterestAt && (
            <span className="hue-lime icon-dot inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-bold">
              <Sparkles className="size-3" aria-hidden />
              {t("admin.wantsAi")}
            </span>
          )}
          {m.role === "admin" && (
            <span className="hue-peri icon-dot inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-bold">
              <ShieldCheck className="size-3" aria-hidden />
              {t("admin.adminBadge")}
            </span>
          )}
        </p>
        <p className="mt-1 text-xs font-medium text-text-2">{meta.join(" · ")}</p>
      </div>

      <div className="flex items-center gap-2">
        <span className={`${STATUS_HUE[m.status]} icon-dot rounded-full px-2.5 py-1 text-xs font-bold`}>
          {t(`admin.status.${m.status}`)}
        </span>
        {!self && (
          <div className="ml-auto flex items-center gap-1 sm:ml-2" role="group" aria-label={t("admin.actionsFor", { email: m.email })}>
            {busy ? (
              <LoaderCircle className="mx-3 size-4 text-text-2 motion-safe:animate-spin" aria-hidden />
            ) : (
              <>
                {m.status === "pending" && (
                  <button type="button" onClick={() => onAction("approve")} className={`${ghost} bg-lime text-on-lime`}>
                    <UserCheck className="size-4" aria-hidden /> {t("admin.approve")}
                  </button>
                )}
                {m.status === "approved" && (
                  <button type="button" onClick={() => onAction("disable")} className={`${ghost} hover:bg-surface-2`}>
                    <UserMinus className="size-4" aria-hidden /> {t("admin.disable")}
                  </button>
                )}
                {m.status === "disabled" && (
                  <button type="button" onClick={() => onAction("enable")} className={`${ghost} bg-surface-2 hover:bg-surface-3`}>
                    <UserPlus className="size-4" aria-hidden /> {t("admin.enable")}
                  </button>
                )}
                {m.status !== "pending" && (
                  <button
                    type="button"
                    onClick={() => onAction("reset")}
                    aria-label={`${t("admin.resetPassword")}: ${m.email}`}
                    title={t("admin.resetPassword")}
                    className={`grid size-10 place-items-center rounded-full text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
                  >
                    <KeyRound className="size-4" aria-hidden />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onAction("remove")}
                  aria-label={`${t(m.status === "pending" ? "admin.decline" : "admin.remove")}: ${m.email}`}
                  title={t(m.status === "pending" ? "admin.decline" : "admin.remove")}
                  className={`grid size-10 place-items-center rounded-full text-coral hover:bg-coral/10 ${press}`}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function ConfirmDialog({ confirm, onClose, onConfirm }: { confirm: Confirm | null; onClose: () => void; onConfirm: (c: Confirm) => void }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const id = useId();
  // Keep the last request on screen while the dialog closes.
  const [shown, setShown] = useState<Confirm | null>(confirm);

  useEffect(() => {
    if (!confirm) return;
    opener.current = document.activeElement;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown(confirm);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [confirm]);

  const kind = shown?.kind ?? "remove";
  const destructive = kind === "remove" || kind === "decline";
  const Icon = destructive ? Trash2 : kind === "reset" ? KeyRound : UserMinus;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-b`}
      onClose={() => {
        onClose();
        (opener.current as HTMLElement | null)?.focus?.();
      }}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card bg-surface p-0 text-text shadow-card backdrop:bg-black/50"
    >
      <form
        method="dialog"
        className="p-6"
        onSubmit={(e) => {
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          if (submitter?.value === "yes" && shown) onConfirm(shown);
        }}
      >
        <span className={`${destructive ? "hue-coral" : "hue-neutral"} icon-dot grid size-11 place-items-center rounded-full`} aria-hidden>
          <Icon className="size-5" strokeWidth={1.9} />
        </span>
        <h2 id={`${id}-t`} className="mt-4 text-lg font-bold tracking-[-0.02em]">
          {t(`admin.confirm.${kind}Title`)}
        </h2>
        <p id={`${id}-b`} className="mt-1.5 break-words text-sm leading-snug text-text-2">
          {t(`admin.confirm.${kind}Body`, { email: shown?.member.email ?? "" })}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="submit" value="no" autoFocus className={`${ghost} bg-surface-2 px-4 hover:bg-surface-3`}>
            {t("admin.confirm.keep")}
          </button>
          <button type="submit" value="yes" className={`${ghost} px-4 ${destructive ? "bg-coral text-white" : "bg-text text-bg"}`}>
            {t(`admin.confirm.${kind}Cta`)}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Shows a freshly issued one-time password once, with a copy button. Closing it forgets it. */
function IssuedDialog({ issued, onClose }: { issued: Issued | null; onClose: () => void }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!issued) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCopied(false);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [issued]);

  async function copy() {
    if (!issued) return;
    await navigator.clipboard.writeText(issued.temporary).catch(() => {});
    setCopied(true);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-b`}
      onClose={onClose}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card bg-surface p-0 text-text shadow-card backdrop:bg-black/50"
    >
      <form method="dialog" className="p-6">
        <span className="hue-lime icon-dot grid size-11 place-items-center rounded-full" aria-hidden>
          <KeyRound className="size-5" strokeWidth={1.9} />
        </span>
        <h2 id={`${id}-t`} className="mt-4 text-lg font-bold tracking-[-0.02em]">
          {t("admin.issued.title")}
        </h2>
        <p id={`${id}-b`} className="mt-1.5 break-words text-sm leading-snug text-text-2">
          {t("admin.issued.body", { email: issued?.email ?? "" })}
        </p>
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-surface-2 p-2 pl-4">
          <code className="min-w-0 flex-1 whitespace-nowrap font-mono text-sm font-bold sm:text-base" translate="no">
            {issued?.temporary}
          </code>
          <button type="button" onClick={() => void copy()} className={`${ghost} shrink-0 bg-lime text-on-lime`}>
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {t(copied ? "admin.issued.copied" : "admin.issued.copy")}
          </button>
        </div>
        <p className="mt-3 text-xs font-medium leading-snug text-text-2">{t("admin.issued.note")}</p>
        <div className="mt-6 flex justify-end">
          <button type="submit" className={`${ghost} bg-text px-4 text-bg`}>
            {t("admin.issued.done")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
