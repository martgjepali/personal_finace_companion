"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { formatMoney, parseAmount, type Money } from "@/lib/money";

const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

/**
 * Inline amount entry: a labelled field with the currency mark, Save, a
 * one-tap quick answer (e.g. "Still 9,500 L" or "112,000 L as expected"), and
 * Cancel. Accepts any common way of typing an amount (see parseAmount).
 */
export function AmountForm({
  label,
  current,
  quickLabel,
  onSave,
  onCancel,
}: {
  label: string;
  /** Sets the currency, the placeholder and the quick answer's amount. */
  current: Money;
  quickLabel: string;
  onSave: (minor: number) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const symbol = current.currency === "EUR" ? "€" : "L";

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseAmount(text, current.currency);
    if (!parsed) return setError(true);
    onSave(parsed.minor);
  }

  return (
    <form onSubmit={submit} className="mt-3.5 border-t border-line pt-3.5" noValidate>
      <label htmlFor={id} className="text-xs font-bold text-text-2">
        {label}
      </label>
      <div
        className={`mt-2 flex items-center gap-2 rounded-full bg-surface-2 py-1.5 pl-4 pr-1.5 ${error ? "ring-2 ring-coral" : "focus-within:ring-2 focus-within:ring-lime-ink"}`}
      >
        <input
          ref={input}
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          aria-invalid={error}
          aria-describedby={error ? `${id}-err` : undefined}
          placeholder={formatMoney(current, lang)
            .replace(/[^\d.,\s  ]/g, "")
            .trim()}
          className="num min-w-0 flex-1 bg-transparent text-base font-bold outline-none placeholder:font-semibold placeholder:text-text-3"
        />
        <span className="text-sm font-bold text-text-2" aria-hidden>
          {symbol}
        </span>
        <button type="submit" className={`h-9 rounded-full bg-lime px-4 text-xs font-bold text-on-lime ${press}`}>
          {t("form.save")}
        </button>
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-2 text-xs font-semibold text-coral">
          {t("form.invalid")}
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onSave(current.minor)}
          className={`h-9 rounded-full bg-surface-2 px-4 text-xs font-bold hover:bg-surface-3 ${press}`}
        >
          {quickLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={`flex h-9 items-center gap-1 rounded-full px-3 text-xs font-bold text-text-2 hover:text-text ${press}`}
        >
          <X className="size-3.5" aria-hidden /> {t("form.cancel")}
        </button>
      </div>
    </form>
  );
}
