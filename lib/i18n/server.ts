import { createTranslator } from "./translate";
import { DEFAULT_LOCALE, type Locale } from "./types";

export async function getServerLocale(): Promise<Locale> {
  return DEFAULT_LOCALE;
}

export async function getServerI18n() {
  const lang = DEFAULT_LOCALE;
  const t = createTranslator(lang);
  return { lang, t, isEnabled: false };
}
