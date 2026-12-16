"use client";

import { motion } from "framer-motion";
import { useId, useRef, type KeyboardEvent } from "react";

interface Option<T extends string | number> {
  value: T;
  label: string;
}

// A radio group drawn as a pill switch. Keyboard follows the ARIA radio-group
// pattern: one tab stop (the selected option), arrows and Home/End move and select.
export function Segmented<T extends string | number>({
  options, value, onChange, label, size = "md",
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const h = size === "sm" ? "h-8 text-xs px-3" : "h-9 text-[0.8rem] px-3.5";
  const current = Math.max(0, options.findIndex((o) => o.value === value));

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (current === last ? 0 : current + 1)
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (current === 0 ? last : current - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-surface-2 p-1">
      {options.map((o, i) => {
        const selected = i === current;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={onKeyDown}
            className={`relative rounded-full font-semibold transition-colors duration-150 ${h} ${
              selected ? "text-on-lime" : "text-text-2 hover:text-text"
            }`}
          >
            {selected && (
              <motion.span
                layoutId={`seg-${id}`}
                className="seg-pill absolute inset-0 rounded-full bg-lime"
                aria-hidden
              />
            )}
            <span className="relative num">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
