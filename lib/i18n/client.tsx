"use client";

import React, { createContext, useCallback, useContext, useMemo } from "react";
import { translate } from "./translate";
import { DEFAULT_LOCALE, type Locale, type TranslateVars } from "./types";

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
  children,
}: {
  initialLang?: Locale;
  children: React.ReactNode;
}) {
  const setLang = useCallback((_nextLang: Locale) => {}, []);

  const t = useCallback(
    (key: string, vars?: TranslateVars) => translate(DEFAULT_LOCALE, key, vars),
    []
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang: DEFAULT_LOCALE,
      isEnabled: false,
      setLang,
      t,
    }),
    [setLang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
