import { cookies } from "next/headers";
import { createTranslator } from "./translate";
import {
  DEFAULT_LOCALE,
  LANG_COOKIE_NAME,
  isI18nEnabled,
  normalizeLocale,
  type Locale,
} from "./types";

export async function getServerLocale(): Promise<Locale> {
  if (!isI18nEnabled()) {
    return DEFAULT_LOCALE;
  }

  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LANG_COOKIE_NAME)?.value;
    return normalizeLocale(raw);
  } catch {
    return DEFAULT_LOCALE;
  }
}

export async function getServerI18n() {
  const lang = await getServerLocale();
  const t = createTranslator(lang);
  return { lang, t, isEnabled: isI18nEnabled() };
}
