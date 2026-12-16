"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { newId, useLabel, useLedger } from "@/components/ledger-store";
import { usePrefs } from "@/components/providers";
import { fmtDay } from "@/components/map/format";
import {
  addCheckIn,
  deleteAccount,
  deleteCheckIn,
  deleteDebt,
  deleteEntry,
  deleteFlow,
  dueDateOf,
  editCheckIn,
  ruleFor,
  saveAccount,
  saveDebt,
  saveEntry,
  markPaid,
  saveFlow,
  startOf,
  type Repeat,
} from "@/lib/edit";
import { ACCOUNT_ICONS, DEBT_ICONS, EXPENSE_ICONS, INCOME_ICONS, SUBSCRIPTION_ICONS } from "@/lib/icons";
import type { Account, Debt, Flow, FlowKind, Hue, IncomeEntry, Ledger } from "@/lib/ledger";
import { formatMoney, MINOR_PER_MAJOR, parseAmount, type Currency, type Money } from "@/lib/money";
import { safeCancelUrl } from "@/lib/subscriptions";
import { setGoal } from "@/lib/trophies";
import { CheckField, ChoiceField, LookField, MoneyField, SelectField, TextField } from "./fields";
import { Sheet } from "./sheet";

// ── Helpers ─────────────────────────────────────────────────────────────────

/** An amount as someone would type it: 112000, 10.99. */
export function amountText(m: Money | undefined): string {
  if (!m) return "";
  const per = MINOR_PER_MAJOR[m.currency];
  return m.minor % per === 0 ? String(m.minor / per) : (m.minor / per).toFixed(2);
}

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** "6.9" or "6,90" → 690 basis points. */
export function parseRate(text: string): number | null {
  const m = text
    .trim()
    .replace("%", "")
    .match(/^(\d{1,3})(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return bp <= 10_000 ? bp : null;
}

/**
 * Keep a sample item's translated name when the person didn't change it,
 * so it still switches language; otherwise store what they typed.
 */
function keepLabel(original: string | undefined, shown: string, typed: string) {
  return original && typed.trim() === shown ? original : typed.trim();
}

function useAmount(initial?: Money, fallback: Currency = "ALL") {
  const [text, setText] = useState(amountText(initial));
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? fallback);
  return { text, setText, currency, setCurrency, parse: () => parseAmount(text, currency) };
}

// ── Income source, expense, subscription ────────────────────────────────────

type EditableKind = Exclude<FlowKind, "debt">;

const DEFAULTS: Record<EditableKind, { icon: string; hue: Hue; icons: readonly string[]; repeats: Repeat[] }> = {
  income: { icon: "briefcase", hue: "lime", icons: INCOME_ICONS, repeats: ["monthly", "weekly", "yearly", "once"] },
  expense: { icon: "receipt", hue: "sky", icons: EXPENSE_ICONS, repeats: ["monthly", "weekly", "yearly", "once"] },
  subscription: { icon: "sparkles", hue: "peri", icons: SUBSCRIPTION_ICONS, repeats: ["monthly", "yearly", "weekly"] },
};

export function FlowEditor({
  kind,
  flow,
  onClose,
  defaultRepeat,
}: {
  kind: EditableKind;
  flow?: Flow;
  onClose: () => void;
  /** For a new entry: start on this repeat (the home screen's "Add expense" means money just spent). */
  defaultRepeat?: Repeat;
}) {
  const { t } = useTranslation();
  const { currency: prefCurrency } = usePrefs();
  const { ledger, update } = useLedger();
  const label = useLabel();
  const today = ledger!.today;
  const d = DEFAULTS[kind];
  const shownName = label(flow?.label);

  const [name, setName] = useState(shownName);
  const amount = useAmount(flow?.amount, prefCurrency);
  const [repeat, setRepeat] = useState<Repeat>(flow ? flow.recurrence.kind : (defaultRepeat ?? d.repeats[0]));
  const [date, setDate] = useState(flow ? dueDateOf(flow.recurrence, today) : today);
  const [category, setCategory] = useState<NonNullable<Flow["category"]>>(flow?.category ?? "bills");
  const [budget, setBudget] = useState(!!flow?.budget);
  const [cancelUrl, setCancelUrl] = useState(flow?.cancelUrl ?? "");
  const [icon, setIcon] = useState(flow?.icon ?? d.icon);
  const [hue, setHue] = useState<Hue>(flow?.hue ?? d.hue);
  const [tried, setTried] = useState(false);

  const parsed = amount.parse();
  const errors = {
    name: !name.trim() ? t("edit.errName") : null,
    amount: !parsed || parsed.minor <= 0 ? t("edit.errAmount") : null,
    date: !isDay(date) ? t("edit.errDate") : null,
    url: kind === "subscription" && cancelUrl.trim() && !safeCancelUrl(cancelUrl.trim()) ? t("edit.errUrl") : null,
  };
  const show = (e: string | null) => (tried ? e : null);

  function save() {
    setTried(true);
    if (Object.values(errors).some(Boolean) || !parsed) return;
    let recurrence = ruleFor(repeat, date, flow ? startOf(flow.recurrence) : undefined);
    if (flow?.paused && recurrence.kind !== "once" && flow.recurrence.kind !== "once" && flow.recurrence.end) {
      recurrence = { ...recurrence, end: flow.recurrence.end };
    }
    const next: Flow = {
      ...flow,
      id: flow?.id ?? newId(),
      kind,
      label: keepLabel(flow?.label, shownName, name),
      amount: parsed,
      recurrence,
      icon,
      hue,
      ...(kind === "expense" ? { category, budget: budget || undefined } : {}),
      ...(kind === "subscription" ? { cancelUrl: safeCancelUrl(cancelUrl.trim()) ?? undefined } : {}),
    };
    // A new one-time expense dated today or earlier has already been spent: count it as paid on that day.
    const spent = !flow && kind === "expense" && repeat === "once" && date <= today;
    update(
      (l) => (spent ? markPaid(saveFlow(l, next), next.id, date, date) : saveFlow(l, next)),
      t(flow ? "edit.saved" : "edit.added", { name: name.trim() }),
    );
    onClose();
  }

  function remove() {
    if (!flow) return;
    update((l) => deleteFlow(l, flow.id), t("edit.deleted", { name: shownName }), { undo: true });
    onClose();
  }

  const repeatLabel = (r: Repeat) => t(`edit.repeat.${r}`);
  return (
    <Sheet
      title={t(flow ? `edit.title.edit.${kind}` : `edit.title.add.${kind}`)}
      onClose={onClose}
      onSubmit={save}
      onDelete={flow ? remove : undefined}
    >
      <TextField
        label={t("edit.name")}
        value={name}
        onChange={setName}
        error={show(errors.name)}
        placeholder={t(`edit.namePh.${kind}`)}
        autoFocus={!flow}
      />
      <MoneyField
        label={t(kind === "income" ? "edit.amountIn" : "edit.amountOut")}
        value={amount.text}
        onChange={amount.setText}
        currency={amount.currency}
        onCurrency={amount.setCurrency}
        error={show(errors.amount)}
      />
      <ChoiceField
        label={t("edit.repeats")}
        value={repeat}
        onChange={setRepeat}
        options={d.repeats.map((r) => ({ value: r, label: repeatLabel(r) }))}
      />
      <TextField
        type="date"
        label={t(repeat === "once" ? "edit.date" : kind === "subscription" ? "edit.nextRenewal" : "edit.nextDate")}
        hint={repeat === "once" ? undefined : t("edit.dateHint")}
        value={date}
        onChange={setDate}
        error={show(errors.date)}
      />
      {kind === "expense" && (
        <>
          <SelectField
            label={t("edit.category")}
            value={category}
            onChange={setCategory}
            options={(["home", "bills", "groceries", "other"] as const).map((c) => ({ value: c, label: t(`expenses.cat.${c}`) }))}
          />
          <CheckField label={t("edit.budget")} hint={t("edit.budgetHint")} checked={budget} onChange={setBudget} />
        </>
      )}
      {kind === "subscription" && (
        <TextField
          type="url"
          inputMode="url"
          label={t("edit.cancelUrl")}
          hint={t("edit.cancelUrlHint")}
          value={cancelUrl}
          onChange={setCancelUrl}
          placeholder="https://"
          maxLength={500}
          error={show(errors.url)}
        />
      )}
      <LookField icons={d.icons} icon={icon} hue={hue} onIcon={setIcon} onHue={setHue} />
    </Sheet>
  );
}

// ── A payment that arrived ──────────────────────────────────────────────────

const ONE_OFF = "__one-off";

export function EntryEditor({ entry, sourceId, onClose }: { entry?: IncomeEntry; sourceId?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const { ledger, update } = useLedger();
  const label = useLabel();
  const sources = ledger!.flows.filter((f) => f.kind === "income");
  const initialSource = entry ? (entry.sourceId ?? ONE_OFF) : (sourceId ?? sources[0]?.id ?? ONE_OFF);
  const source0 = sources.find((f) => f.id === initialSource);
  const shownName = label(entry?.label);

  const [source, setSource] = useState(initialSource);
  const [name, setName] = useState(shownName);
  const amount = useAmount(entry?.amount ?? source0?.amount, source0?.amount.currency);
  const [date, setDate] = useState(entry?.date ?? ledger!.today);
  const [tried, setTried] = useState(false);

  const oneOff = source === ONE_OFF;
  const parsed = amount.parse();
  const errors = {
    name: oneOff && !name.trim() ? t("edit.errName") : null,
    amount: !parsed || parsed.minor <= 0 ? t("edit.errAmount") : null,
    date: !isDay(date) ? t("edit.errDate") : null,
  };
  const show = (e: string | null) => (tried ? e : null);

  function pickSource(id: string) {
    setSource(id);
    const f = sources.find((x) => x.id === id);
    // A fresh entry follows the source's usual amount until the person types their own.
    if (f && !entry) {
      amount.setText(amountText(f.amount));
      amount.setCurrency(f.amount.currency);
    }
  }

  function save() {
    setTried(true);
    if (Object.values(errors).some(Boolean) || !parsed) return;
    const next: IncomeEntry = {
      id: entry?.id ?? newId(),
      sourceId: oneOff ? null : source,
      ...(oneOff ? { label: keepLabel(entry?.label, shownName, name) } : {}),
      date,
      amount: parsed,
    };
    const who = oneOff ? name.trim() : label(sources.find((f) => f.id === source)?.label);
    update((l) => saveEntry(l, next), t(entry ? "edit.saved" : "income.saved", { name: who, amount: formatMoney(parsed, lang) }));
    onClose();
  }

  function remove() {
    if (!entry) return;
    const who = entry.sourceId ? label(sources.find((f) => f.id === entry.sourceId)?.label) : shownName || t("income.oneOff");
    update((l) => deleteEntry(l, entry.id), t("edit.deletedPayment", { name: who, amount: formatMoney(entry.amount, lang) }), {
      undo: true,
    });
    onClose();
  }

  return (
    <Sheet
      title={t(entry ? "edit.title.edit.entry" : "edit.title.add.entry")}
      onClose={onClose}
      onSubmit={save}
      onDelete={entry ? remove : undefined}
    >
      <SelectField
        label={t("edit.from")}
        value={source}
        onChange={pickSource}
        options={[...sources.map((f) => ({ value: f.id, label: label(f.label) })), { value: ONE_OFF, label: t("edit.oneOffSource") }]}
      />
      {oneOff && (
        <TextField
          label={t("edit.fromWho")}
          value={name}
          onChange={setName}
          error={show(errors.name)}
          placeholder={t("edit.namePh.entry")}
        />
      )}
      <MoneyField
        label={t("edit.amountIn")}
        value={amount.text}
        onChange={amount.setText}
        currency={amount.currency}
        onCurrency={amount.setCurrency}
        error={show(errors.amount)}
      />
      <TextField type="date" label={t("edit.arrivedOn")} value={date} onChange={setDate} error={show(errors.date)} />
    </Sheet>
  );
}

// ── Accounts ────────────────────────────────────────────────────────────────

const ACCOUNT_TYPES: Account["type"][] = ["bank", "savings", "cash", "card"];
const TYPE_ICON: Record<Account["type"], string> = { bank: "landmark", savings: "piggy-bank", cash: "wallet", card: "credit-card" };

export function AccountEditor({ account, onClose }: { account?: Account; onClose: () => void }) {
  const { t } = useTranslation();
  const { currency: prefCurrency } = usePrefs();
  const { ledger, update } = useLedger();
  const label = useLabel();
  const shownName = label(account?.name);
  const [name, setName] = useState(shownName);
  const [type, setType] = useState<Account["type"]>(account?.type ?? "bank");
  const amount = useAmount(undefined, prefCurrency);
  const [icon, setIcon] = useState(account?.icon ?? "landmark");
  const [hue, setHue] = useState<Hue>(account?.hue ?? "sky");
  const [tried, setTried] = useState(false);

  const parsed = amount.parse();
  const errors = {
    name: !name.trim() ? t("edit.errName") : null,
    amount: !account && !parsed ? t("edit.errBalance") : null,
  };
  const show = (e: string | null) => (tried ? e : null);

  function pickType(next: Account["type"]) {
    // Follow the type with a matching icon until the person picks one themselves.
    if (icon === TYPE_ICON[type]) setIcon(TYPE_ICON[next]);
    setType(next);
  }

  function save() {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const next: Account = account
      ? { ...account, name: keepLabel(account.name, shownName, name), type, icon, hue }
      : { id: newId(), name: name.trim(), type, icon, hue, balance: parsed!, balanceDate: ledger!.today, history: [] };
    update((l) => saveAccount(l, next), t(account ? "edit.saved" : "edit.added", { name: name.trim() }));
    onClose();
  }

  function remove() {
    if (!account) return;
    update((l) => deleteAccount(l, account.id), t("edit.deleted", { name: shownName }), { undo: true });
    onClose();
  }

  return (
    <Sheet
      title={t(account ? "edit.title.edit.account" : "edit.title.add.account")}
      onClose={onClose}
      onSubmit={save}
      onDelete={account ? remove : undefined}
    >
      <TextField
        label={t("edit.name")}
        value={name}
        onChange={setName}
        error={show(errors.name)}
        placeholder={t("edit.namePh.account")}
        autoFocus={!account}
      />
      <SelectField
        label={t("edit.accountType")}
        value={type}
        onChange={pickType}
        options={ACCOUNT_TYPES.map((v) => ({ value: v, label: t(`edit.type.${v}`) }))}
      />
      {account ? (
        <p className="text-xs leading-snug text-text-2">{t("edit.accountCurrency", { currency: account.balance.currency })}</p>
      ) : (
        <MoneyField
          label={t("edit.balanceNow")}
          hint={t("edit.balanceHint")}
          value={amount.text}
          onChange={amount.setText}
          currency={amount.currency}
          onCurrency={amount.setCurrency}
          error={show(errors.amount)}
        />
      )}
      <LookField icons={ACCOUNT_ICONS} icon={icon} hue={hue} onIcon={setIcon} onHue={setHue} />
    </Sheet>
  );
}

/** Add a past check-in, or fix or remove one already logged. */
export function CheckInEditor({ account, date: oldDate, onClose }: { account: Account; date?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const { ledger, update } = useLedger();
  const label = useLabel();
  const all = [{ date: account.balanceDate, balance: account.balance }, ...account.history];
  const snap = all.find((s) => s.date === oldDate);
  const amount = useAmount(snap?.balance, account.balance.currency);
  const [date, setDate] = useState(oldDate ?? ledger!.today);
  const [tried, setTried] = useState(false);
  const parsed = amount.parse();
  const taken = date !== oldDate && all.some((s) => s.date === date);
  const errors = {
    amount: !parsed ? t("edit.errBalance") : null,
    date: !isDay(date) ? t("edit.errDate") : date > ledger!.today ? t("edit.errFuture") : taken ? t("edit.errTaken") : null,
  };
  const show = (e: string | null) => (tried ? e : null);
  const name = label(account.name);

  function save() {
    setTried(true);
    if (Object.values(errors).some(Boolean) || !parsed) return;
    const msg = t("accounts.saved", { name, amount: formatMoney(parsed, lang) });
    update((l: Ledger) => (oldDate ? editCheckIn(l, account.id, oldDate, parsed, date) : addCheckIn(l, account.id, parsed, date)), msg);
    onClose();
  }
  function remove() {
    if (!oldDate) return;
    update((l) => deleteCheckIn(l, account.id, oldDate), t("edit.deletedCheckIn", { name, date: fmtDay(oldDate, lang) }), { undo: true });
    onClose();
  }

  return (
    <Sheet
      title={t(oldDate ? "edit.title.edit.checkIn" : "edit.title.add.checkIn", { name })}
      onClose={onClose}
      onSubmit={save}
      onDelete={oldDate && all.length > 1 ? remove : undefined}
    >
      <MoneyField
        label={t("edit.balance")}
        value={amount.text}
        onChange={amount.setText}
        currency={amount.currency}
        error={show(errors.amount)}
      />
      <TextField type="date" label={t("edit.countedOn")} value={date} onChange={setDate} error={show(errors.date)} />
      {oldDate && all.length === 1 && <p className="text-xs leading-snug text-text-2">{t("edit.lastCheckIn")}</p>}
    </Sheet>
  );
}

// ── Debts ───────────────────────────────────────────────────────────────────

export function DebtEditor({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const { t } = useTranslation();
  const { currency: prefCurrency, lang } = usePrefs();
  const { update } = useLedger();
  const label = useLabel();
  const shownName = label(debt?.label);
  const [name, setName] = useState(shownName);
  const [currency, setCurrency] = useState<Currency>(debt?.currentBalance.currency ?? prefCurrency);
  const [original, setOriginal] = useState(amountText(debt?.originalPrincipal));
  const [balance, setBalance] = useState(amountText(debt?.currentBalance));
  const [min, setMin] = useState(amountText(debt?.minPayment));
  const [rate, setRate] = useState(debt ? String(debt.rateBp / 100).replace(".", lang === "sq" ? "," : ".") : "");
  const [dueDay, setDueDay] = useState(String(debt?.dueDay ?? 15));
  const [icon, setIcon] = useState(debt?.icon ?? "credit-card");
  const [hue, setHue] = useState<Hue>(debt?.hue ?? "coral");
  const [tried, setTried] = useState(false);

  const pOriginal = parseAmount(original, currency);
  const pBalance = parseAmount(balance, currency);
  const pMin = parseAmount(min, currency);
  const pRate = parseRate(rate || "0");
  const errors = {
    name: !name.trim() ? t("edit.errName") : null,
    original: !pOriginal || pOriginal.minor <= 0 ? t("edit.errAmount") : null,
    balance:
      !pBalance || pBalance.minor < 0
        ? t("edit.errAmount")
        : pOriginal && pBalance.minor > pOriginal.minor * 3
          ? t("edit.errBalanceHigh")
          : null,
    min: !pMin || (pMin.minor <= 0 && (pBalance?.minor ?? 0) > 0) ? t("edit.errAmount") : null,
    rate: pRate === null ? t("edit.errRate") : null,
  };
  const show = (e: string | null) => (tried ? e : null);

  function save() {
    setTried(true);
    if (Object.values(errors).some(Boolean) || !pOriginal || !pBalance || !pMin || pRate === null) return;
    const next: Debt = {
      id: debt?.id ?? newId(),
      label: keepLabel(debt?.label, shownName, name),
      originalPrincipal: pOriginal,
      currentBalance: pBalance,
      minPayment: pMin,
      rateBp: pRate,
      dueDay: Number(dueDay),
      icon,
      hue,
    };
    update((l) => saveDebt(l, next), t(debt ? "edit.saved" : "edit.added", { name: name.trim() }));
    onClose();
  }
  function remove() {
    if (!debt) return;
    update((l) => deleteDebt(l, debt.id), t("edit.deleted", { name: shownName }), { undo: true });
    onClose();
  }

  return (
    <Sheet
      title={t(debt ? "edit.title.edit.debt" : "edit.title.add.debt")}
      onClose={onClose}
      onSubmit={save}
      onDelete={debt ? remove : undefined}
    >
      <TextField
        label={t("edit.name")}
        value={name}
        onChange={setName}
        error={show(errors.name)}
        placeholder={t("edit.namePh.debt")}
        autoFocus={!debt}
      />
      <ChoiceField
        label={t("edit.currency")}
        value={currency}
        onChange={setCurrency}
        options={[
          { value: "ALL", label: "ALL" },
          { value: "EUR", label: "EUR" },
        ]}
      />
      <MoneyField label={t("edit.borrowed")} value={original} onChange={setOriginal} currency={currency} error={show(errors.original)} />
      <MoneyField label={t("edit.stillOwed")} value={balance} onChange={setBalance} currency={currency} error={show(errors.balance)} />
      <MoneyField label={t("edit.minPayment")} value={min} onChange={setMin} currency={currency} error={show(errors.min)} />
      <TextField
        label={t("edit.rate")}
        hint={t("edit.rateHint")}
        inputMode="decimal"
        value={rate}
        onChange={setRate}
        placeholder="0"
        error={show(errors.rate)}
      />
      <SelectField
        label={t("edit.dueDay")}
        value={dueDay}
        onChange={setDueDay}
        options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
      />
      <LookField icons={DEBT_ICONS} icon={icon} hue={hue} onIcon={setIcon} onHue={setHue} />
    </Sheet>
  );
}

// ── Savings goal (Rainy Day trophy) ─────────────────────────────────────────

export function GoalEditor({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { currency: prefCurrency, lang } = usePrefs();
  const { ledger, update } = useLedger();
  const goal = ledger!.trophies.goal;
  const amount = useAmount(goal, prefCurrency);
  const [tried, setTried] = useState(false);
  const parsed = amount.parse();
  const error = tried && !parsed ? t("edit.errAmount") : null;

  function save() {
    setTried(true);
    if (!parsed) return;
    update((l) => setGoal(l, parsed), t("trophy.goalSaved", { amount: formatMoney(parsed, lang) }));
    onClose();
  }
  function remove() {
    update((l) => setGoal(l, undefined), t("trophy.goalRemoved"), { undo: true });
    onClose();
  }

  return (
    <Sheet
      title={t(goal ? "trophy.goalEdit" : "trophy.goalSet")}
      onClose={onClose}
      onSubmit={save}
      onDelete={goal ? remove : undefined}
      deleteLabel={t("trophy.goalDelete")}
    >
      <MoneyField
        label={t("trophy.goalLabel")}
        hint={t("trophy.goalHint")}
        value={amount.text}
        onChange={amount.setText}
        currency={amount.currency}
        onCurrency={amount.setCurrency}
        error={error}
      />
    </Sheet>
  );
}
