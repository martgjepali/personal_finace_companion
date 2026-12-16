"use client";

import { Moon, Sun, SunMoon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { usePrefs } from "@/components/providers";
import type { ThemePref } from "@/lib/theme";

const ORDER: ThemePref[] = ["system", "light", "dark"];
const ICON = { system: SunMoon, light: Sun, dark: Moon };

/** Cycles System → Light → Dark. The icon shows the current choice. */
export function ThemeButton({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const { theme, setTheme } = usePrefs();
  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
  const Icon = ICON[theme];
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={t("theme.label", { mode: t(`theme.${theme}`), next: t(`theme.${next}`) })}
      title={t(`theme.${theme}`)}
      className={`grid size-10 place-items-center rounded-full bg-surface shadow-card hover:bg-surface-2 ${className}`}
    >
      <Icon className="size-[1.1rem] text-peri" strokeWidth={2} aria-hidden />
    </button>
  );
}
