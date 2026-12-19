"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { I18nextProvider } from "react-i18next";
import { MotionConfig } from "framer-motion";
import i18n, { LANG_STORAGE_KEY, type Lang } from "@/i18n/client";
import type { Currency } from "@/lib/money";
import { LedgerProvider } from "@/components/ledger-store";
import { applyTheme, THEME_STORAGE_KEY, type ThemePref } from "@/lib/theme";

interface Prefs {
  lang: Lang;
  setLang: (l: Lang) => void;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  theme: ThemePref;
  setTheme: (t: ThemePref) => void;
}

const PrefsContext = createContext<Prefs | null>(null);
const CURRENCY_STORAGE_KEY = "pfc.currency";

export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [currency, setCurrencyState] = useState<Currency>("ALL");
  const [theme, setThemeState] = useState<ThemePref>("system");

  useEffect(() => {
    const stored = localStorage.getItem(LANG_STORAGE_KEY);
    const initial: Lang = stored === "sq" || stored === "en" ? stored : navigator.language.toLowerCase().startsWith("sq") ? "sq" : "en";
    const storedCurrency = localStorage.getItem(CURRENCY_STORAGE_KEY);
    // Reading persisted preferences after mount keeps server and client markup identical.
    /* eslint-disable react-hooks/set-state-in-effect */
    setLangState(initial);
    if (storedCurrency === "EUR" || storedCurrency === "ALL") setCurrencyState(storedCurrency);
    const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === "light" || storedTheme === "dark") setThemeState(storedTheme);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Installable app + offline page (see public/sw.js; it stores nothing private).
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  useEffect(() => {
    i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(LANG_STORAGE_KEY, l);
    setLangState(l);
  }, []);
  const setCurrency = useCallback((c: Currency) => {
    localStorage.setItem(CURRENCY_STORAGE_KEY, c);
    setCurrencyState(c);
  }, []);

  const setTheme = useCallback((next: ThemePref) => {
    if (next === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, next);
    applyTheme(next);
    setThemeState(next);
  }, []);

  const value = useMemo(
    () => ({ lang, setLang, currency, setCurrency, theme, setTheme }),
    [lang, setLang, currency, setCurrency, theme, setTheme],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <PrefsContext.Provider value={value}>
        <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 520, damping: 40 }}>
          <LedgerProvider>{children}</LedgerProvider>
        </MotionConfig>
      </PrefsContext.Provider>
    </I18nextProvider>
  );
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside <Providers>");
  return ctx;
}
