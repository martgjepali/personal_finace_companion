"use client";

import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Trash2, X } from "lucide-react";

const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

/**
 * A form in a modal: a bottom sheet on phones, a centred card on larger screens.
 * Native <dialog> gives the focus trap, Escape to close and the backdrop.
 * Focus goes back to whatever opened it.
 */
export function Sheet({
  title,
  onClose,
  onSubmit,
  onDelete,
  deleteLabel,
  submitLabel,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  submitLabel?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    // showModal focuses the first button (Close); start on the field marked to type in, else the first field.
    dialog?.querySelector<HTMLElement>("[data-autofocus], input, select")?.focus();
    const back = opener.current;
    return () => {
      // Close first: while the dialog is modal, the page behind it can't take focus.
      if (dialog?.open) dialog.close();
      // Back to what opened the sheet; if that was deleted, to the page heading.
      const target = back instanceof HTMLElement && back.isConnected ? back : document.querySelector<HTMLElement>("main h1");
      if (target && !back?.isConnected) target.tabIndex = -1;
      target?.focus();
    };
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
    // If the form stayed open, something is invalid: take the person to the first problem.
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[28px] bg-surface p-0 text-text shadow-card backdrop:bg-black/50 motion-safe:animate-[sheet-up_200ms_ease-out] sm:inset-0 sm:m-auto sm:max-h-[88dvh] sm:w-[min(32rem,calc(100vw-2rem))] sm:rounded-card"
    >
      <form onSubmit={submit} noValidate className="flex max-h-[inherit] flex-col">
        <div className="flex items-center gap-3 px-5 pb-2 pt-5 sm:px-6">
          <h2 id="sheet-title" className="min-w-0 flex-1 text-lg font-bold tracking-[-0.02em]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("form.cancel")}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 hover:bg-surface-3"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 py-3 sm:px-6">{children}</div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-5">
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className={`mr-auto flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-coral hover:bg-coral/10 ${press}`}
            >
              <Trash2 className="size-4" aria-hidden /> {deleteLabel ?? t("edit.delete")}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`ml-auto h-11 rounded-full bg-surface-2 px-5 text-sm font-bold hover:bg-surface-3 ${press}`}
          >
            {t("form.cancel")}
          </button>
          <button type="submit" className={`h-11 rounded-full bg-lime px-6 text-sm font-bold text-on-lime ${press}`}>
            {submitLabel ?? t("form.save")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
