"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { translate } from "./translate";
import {
  DEFAULT_LOCALE,
  LANG_COOKIE_MAX_AGE_SECONDS,
  LANG_COOKIE_NAME,
  isI18nEnabled,
  normalizeLocale,
  type Locale,
  type TranslateVars,
} from "./types";

interface I18nContextValue {
  lang: Locale;
  isEnabled: boolean;
  setLang: (nextLang: Locale) => void;
  t: (key: string, vars?: TranslateVars) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: DEFAULT_LOCALE,
  isEnabled: false,
  setLang: () => {},
  t: (key: string, vars?: TranslateVars) => translate(DEFAULT_LOCALE, key, vars),
});

export function I18nProvider({
  initialLang = DEFAULT_LOCALE,
  children,
}: {
  initialLang?: Locale;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const enabled = isI18nEnabled();
  const [lang, setLangState] = useState<Locale>(
    enabled ? normalizeLocale(initialLang) : DEFAULT_LOCALE
  );

  const setLang = useCallback(
    (nextLang: Locale) => {
      if (!enabled) return;
      const resolved = normalizeLocale(nextLang);
      if (resolved === lang) return;

      setLangState(resolved);

      if (typeof document !== "undefined") {
        document.cookie = `${LANG_COOKIE_NAME}=${resolved}; path=/; max-age=${LANG_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
        document.documentElement.lang = resolved;
      }

      router.refresh();
    },
    [enabled, lang, router]
  );

  const t = useCallback(
    (key: string, vars?: TranslateVars) => translate(enabled ? lang : DEFAULT_LOCALE, key, vars),
    [enabled, lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang: enabled ? lang : DEFAULT_LOCALE,
      isEnabled: enabled,
      setLang,
      t,
    }),
    [enabled, lang, setLang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
