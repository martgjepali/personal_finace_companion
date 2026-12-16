"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Pencil, Plus } from "lucide-react";
import { useLedger } from "@/components/ledger-store";

const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

/** Shown while the wallet still holds the built-in sample data. */
export function SampleNote() {
  const { t } = useTranslation();
  const { source } = useLedger();
  if (source !== "sample") return null;
  return (
    <p className="mt-3 flex flex-wrap items-start gap-x-2 gap-y-1 text-xs font-medium leading-snug text-text-2">
      <span className="shrink-0 rounded-full border border-dashed border-apricot/60 px-2 py-0.5 font-bold text-apricot">
        {t("demoBadge")}
      </span>
      <span className="pt-0.5">
        {t("sample.note")}{" "}
        <Link href="/settings#wallet" className="font-bold text-text underline underline-offset-2">
          {t("sample.start")}
        </Link>
      </span>
    </p>
  );
}

/** Small pill button: "+ Add source". */
export function AddButton({ label, onClick, primary = false }: { label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-bold ${primary ? "bg-lime text-on-lime" : "bg-surface shadow-card hover:bg-surface-2"} ${press}`}
    >
      <Plus className="size-4" strokeWidth={2.4} aria-hidden /> {label}
    </button>
  );
}

/** Round pencil button for editing one item. */
export function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-9 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
    >
      <Pencil className="size-4" aria-hidden />
    </button>
  );
}
