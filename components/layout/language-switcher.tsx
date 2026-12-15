"use client";

import React from "react";
import { Globe, Languages } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

interface LanguageSwitcherProps {
  variant?: "header" | "mobile-compact" | "drawer";
  className?: string;
}

export function LanguageSwitcher({
  variant = "header",
  className = "",
}: LanguageSwitcherProps) {
  const { lang, setLang, isEnabled, t } = useI18n();

  if (!isEnabled) return null;

  if (variant === "drawer") {
    return (
      <div
        role="group"
        aria-label={t("header.switchLanguageLabel")}
        className={`flex items-center justify-between gap-2 pt-2 border-t border-[#E8DCC8]/40 ${className}`}
      >
        <span className="inline-flex items-center gap-2 text-sm font-medium text-[#3B2416]">
          <Languages className="h-4 w-4 text-[#C8891A]" />
          <span>{t("header.switchLanguageLabel")}</span>
        </span>
        <div className="inline-flex items-center rounded-full border border-[#E8DCC8] bg-[#FFFDF7] p-0.5">
          <button
            type="button"
            onClick={() => setLang("en")}
            aria-pressed={lang === "en"}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
              lang === "en"
                ? "bg-[#3B2416] text-[#FFFDF7]"
                : "text-[#6B5744] hover:text-[#3B2416]"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang("hi")}
            aria-pressed={lang === "hi"}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
              lang === "hi"
                ? "bg-[#3B2416] text-[#FFFDF7]"
                : "text-[#6B5744] hover:text-[#3B2416]"
            }`}
          >
            हिन्दी
          </button>
        </div>
      </div>
    );
  }

  const nextLang = lang === "en" ? "hi" : "en";
  const isCompact = variant === "mobile-compact";

  return (
    <button
      type="button"
      onClick={() => setLang(nextLang)}
      aria-label={t("header.switchLanguageAria")}
      title={lang === "en" ? "हिन्दी में देखें" : "View in English"}
      className={`group inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] shrink-0 ${className}`}
    >
      <span
        className={`inline-flex items-center rounded-full border border-[#E8DCC8] bg-white font-semibold text-[#3B2416] shadow-2xs group-hover:border-[#C8891A] group-hover:bg-[#FFFDF7] transition-colors ${
          isCompact
            ? "h-7 min-[360px]:h-8 gap-0.5 px-1.5 min-[360px]:px-2 text-[10px] min-[360px]:text-[11px]"
            : "h-9 gap-1.5 px-2.5 text-xs"
        }`}
      >
        {!isCompact && (
          <Globe aria-hidden="true" className="h-3.5 w-3.5 text-[#C8891A] shrink-0" />
        )}
        <span
          className={
            lang === "en"
              ? "text-[#9A6612] font-bold underline decoration-[#C8891A] decoration-2 underline-offset-2"
              : "text-[#806B57]"
          }
        >
          EN
        </span>
        <span className="text-[#D7C7AE]" aria-hidden="true">
          /
        </span>
        <span
          className={
            lang === "hi"
              ? "text-[#9A6612] font-bold underline decoration-[#C8891A] decoration-2 underline-offset-2"
              : "text-[#806B57]"
          }
        >
          हि
        </span>
      </span>
    </button>
  );
}
