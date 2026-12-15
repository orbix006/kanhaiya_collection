import enDict from "./en.json";
import hiDict from "./hi.json";
import { EN_ADDITIONS, HI_ADDITIONS } from "./hi-new-strings";
import type { Locale, TranslateVars } from "./types";

type DictTree = Record<string, string | Record<string, string>>;

const DICTIONARIES: Record<Locale, DictTree> = {
  en: { ...(enDict as DictTree), ...EN_ADDITIONS },
  hi: { ...(hiDict as DictTree), ...HI_ADDITIONS },
};

const warnedKeys = new Set<string>();

function resolveNested(dict: DictTree, key: string): string | undefined {
  if (typeof dict[key] === "string") {
    return dict[key] as string;
  }
  const dotIdx = key.indexOf(".");
  if (dotIdx <= 0) return undefined;

  const group = key.slice(0, dotIdx);
  const subKey = key.slice(dotIdx + 1);
  const section = dict[group];
  if (section && typeof section === "object" && typeof section[subKey] === "string") {
    return section[subKey];
  }
  return undefined;
}

function formatVars(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, varName) => {
    const val = vars[varName];
    return val !== undefined && val !== null ? String(val) : full;
  });
}

export function translate(lang: Locale, key: string, vars?: TranslateVars): string {
  const enValue = resolveNested(DICTIONARIES.en, key);

  if (lang === "hi") {
    const hiValue = resolveNested(DICTIONARIES.hi, key);
    if (hiValue !== undefined && hiValue.trim().length > 0) {
      return formatVars(hiValue, vars);
    }
    if (process.env.NODE_ENV === "development" && !warnedKeys.has(`hi:${key}`)) {
      warnedKeys.add(`hi:${key}`);
      console.warn(`[i18n] Missing Hindi translation for key "${key}". Falling back to English.`);
    }
  }

  if (enValue !== undefined) {
    return formatVars(enValue, vars);
  }

  if (process.env.NODE_ENV === "development" && !warnedKeys.has(`en:${key}`)) {
    warnedKeys.add(`en:${key}`);
    console.warn(`[i18n] Unknown translation key "${key}".`);
  }

  return key;
}

export function createTranslator(lang: Locale) {
  return (key: string, vars?: TranslateVars): string => translate(lang, key, vars);
}
