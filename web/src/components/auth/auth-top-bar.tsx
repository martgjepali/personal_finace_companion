"use client";

import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { ThemeButton } from "@/components/theme-button";

const press = "transition-transform duration-150 ease-out active:scale-[0.97]";

/** Brand, language and theme: the top of the pages that stand outside the app (sign-in, waiting). */
export function AuthTopBar() {
  const { t } = useTranslation();
  const { lang, setLang } = usePrefs();
  return (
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
  );
}
