import enDict from "./en.json";
import { EN_ADDITIONS } from "./hi-new-strings";
import type { Locale, TranslateVars } from "./types";

type DictTree = Record<string, string | Record<string, string>>;

const EN_DICTIONARY: DictTree = { ...(enDict as DictTree), ...EN_ADDITIONS };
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

export function translate(_lang: Locale, key: string, vars?: TranslateVars): string {
  const enValue = resolveNested(EN_DICTIONARY, key);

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
