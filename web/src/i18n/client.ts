"use client";

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { resources } from "./resources";

export const LANGS = ["en", "sq"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_STORAGE_KEY = "pfc.lang";

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: "en",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
    returnNull: false,
  });
} else {
  // Hot reload keeps the singleton; refresh its strings so server and client agree.
  for (const [lng, bundle] of Object.entries(resources)) {
    i18n.addResourceBundle(lng, "translation", bundle.translation, true, true);
  }
}

export default i18n;
