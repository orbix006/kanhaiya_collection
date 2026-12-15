export type Locale = "en" | "hi";

// Hindi is the default storefront language with instant English toggle in header.
export const DEFAULT_LOCALE: Locale = "hi";
export const LANG_COOKIE_NAME = "lang";
export const LANG_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year

export type TranslateVars = Record<string, string | number>;

export function isI18nEnabled(): boolean {
  return process.env.NEXT_PUBLIC_I18N !== "false";
}

export function normalizeLocale(raw?: string | null): Locale {
  return raw === "en" ? "en" : "hi";
}
