"use client";

import { createElement, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { Segmented } from "@/components/map/segmented";
import type { Hue } from "@/lib/ledger";
import { iconFor } from "@/lib/icons";
import type { Currency } from "@/lib/money";

export const HUES: Hue[] = ["lime", "mint", "sky", "peri", "apricot", "coral"];
const control = "h-11 w-full rounded-xl bg-surface-2 px-3.5 text-[0.95rem] font-semibold outline-none focus:ring-2 focus:ring-lime-ink";

/** Label, optional hint and error around one control. Children get the ids to wire up. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (a: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}) {
  const id = useId();
  const ids = [hint ? `${id}-h` : "", error ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-h`} className="mt-0.5 text-xs leading-snug text-text-2">
          {hint}
        </p>
      )}
      <div className="mt-1.5">{children({ id, describedBy: ids, invalid: !!error })}</div>
      {error && (
        <p id={`${id}-e`} className="mt-1.5 text-xs font-semibold text-coral">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  placeholder,
  type = "text",
  inputMode,
  maxLength = 80,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  type?: "text" | "url" | "date";
  inputMode?: "text" | "decimal" | "numeric" | "url";
  maxLength?: number;
  autoFocus?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete="off"
          data-autofocus={autoFocus || undefined}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={`${control} ${type === "date" ? "num" : ""} ${invalid ? "ring-2 ring-coral" : ""}`}
        />
      )}
    </Field>
  );
}

/** Amount plus its currency. The text is parsed by the form on save. */
export function MoneyField({
  label,
  value,
  onChange,
  currency,
  onCurrency,
  error,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  currency: Currency;
  onCurrency?: (c: Currency) => void;
  error?: string | null;
  hint?: string;
}) {
  const { t } = useTranslation();
  return (
    <Field label={label} hint={hint} error={error}>
      {({ id, describedBy, invalid }) => (
        <div className="flex items-center gap-2">
          <div
            className={`flex min-w-0 flex-1 items-center rounded-xl bg-surface-2 pr-3.5 focus-within:ring-2 focus-within:ring-lime-ink ${invalid ? "ring-2 ring-coral" : ""}`}
          >
            <input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              value={value}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              onChange={(e) => onChange(e.target.value)}
              placeholder="0"
              className="num h-11 min-w-0 flex-1 bg-transparent pl-3.5 text-base font-bold outline-none placeholder:text-text-3"
            />
            <span className="text-sm font-bold text-text-2" aria-hidden>
              {currency === "EUR" ? "€" : "L"}
            </span>
          </div>
          {onCurrency && (
            <Segmented
              size="sm"
              label={t("edit.currency")}
              value={currency}
              onChange={onCurrency}
              options={[
                { value: "ALL", label: "ALL" },
                { value: "EUR", label: "EUR" },
              ]}
            />
          )}
        </div>
      )}
    </Field>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {({ id, describedBy }) => (
        <div className="relative">
          <select
            id={id}
            value={value}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value as T)}
            className={`${control} appearance-none pr-10`}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-2" aria-hidden />
        </div>
      )}
    </Field>
  );
}

/** A labelled pill switch for a few options. */
export function ChoiceField<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div>
      <div className="text-sm font-semibold" aria-hidden>
        {label}
      </div>
      <div className="mt-1.5 max-w-full overflow-x-auto">
        <Segmented label={label} value={value} onChange={onChange} options={options} size="sm" />
      </div>
    </div>
  );
}

export function CheckField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={hint ? `${id}-h` : undefined}
        className="mt-0.5 size-5 shrink-0 accent-[var(--lime-ink)]"
      />
      <div>
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && (
          <p id={`${id}-h`} className="mt-0.5 text-xs leading-snug text-text-2">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

/** Icon grid and colour row, both radio groups moved with the arrow keys. */
export function LookField({
  icons,
  icon,
  hue,
  onIcon,
  onHue,
}: {
  icons: readonly string[];
  icon: string;
  hue: Hue;
  onIcon: (i: string) => void;
  onHue: (h: Hue) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3">
      <RadioGrid
        label={t("edit.icon")}
        items={icons}
        value={icon}
        onChange={onIcon}
        render={(key, selected) => (
          <span
            className={`hue-${hue} grid size-11 place-items-center rounded-full ${selected ? "icon-dot ring-2 ring-text" : "bg-surface-2 text-text-2"}`}
          >
            {createElement(iconFor(key), { className: "size-5", strokeWidth: 1.9, "aria-hidden": true })}
          </span>
        )}
        name={(key) => t(`icons.${key}`, { defaultValue: key.replace(/-/g, " ") })}
      />
      <RadioGrid
        label={t("edit.colour")}
        items={HUES}
        value={hue}
        onChange={(h) => onHue(h as Hue)}
        render={(h, selected) => (
          <span className={`hue-${h} grid size-11 place-items-center rounded-full`}>
            <span className={`icon-dot grid size-8 place-items-center rounded-full ${selected ? "ring-2 ring-text ring-offset-2 ring-offset-surface" : ""}`}>
              <span className="size-3 rounded-full bg-current" />
            </span>
          </span>
        )}
        name={(h) => t(`hues.${h}`)}
      />
    </div>
  );
}

function RadioGrid({
  label,
  items,
  value,
  onChange,
  render,
  name,
}: {
  label: string;
  items: readonly string[];
  value: string;
  onChange: (v: string) => void;
  render: (item: string, selected: boolean) => ReactNode;
  name: (item: string) => string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, items.indexOf(value));
  function onKey(e: KeyboardEvent) {
    const n = items.length;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? (current + 1) % n
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? (current - 1 + n) % n
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(items[next]);
    refs.current[next]?.focus();
  }
  return (
    <div>
      <div className="text-sm font-semibold" aria-hidden>
        {label}
      </div>
      <div role="radiogroup" aria-label={label} className="mt-1.5 flex flex-wrap gap-1">
        {items.map((item, i) => (
          <button
            key={item}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={i === current}
            aria-label={name(item)}
            tabIndex={i === current ? 0 : -1}
            onClick={() => onChange(item)}
            onKeyDown={onKey}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-lime-ink"
          >
            {render(item, i === current)}
          </button>
        ))}
      </div>
    </div>
  );
}
