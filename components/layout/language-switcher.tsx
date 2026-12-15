"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Globe, Languages } from "lucide-react";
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
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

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

  const isCompact = variant === "mobile-compact";

  const handleSelect = (next: "en" | "hi") => {
    setLang(next);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t("header.switchLanguageAria")}
        aria-expanded={open}
        aria-haspopup="menu"
        title={lang === "hi" ? "हिन्दी (Switch Language)" : "English (Switch Language)"}
        className={`flex items-center justify-center rounded-full text-[#3B2416] hover:bg-[#F8F1E3]/80 hover:text-[#9A6612] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8891A] ${
          isCompact
            ? "h-10 w-10 min-h-[44px] min-w-[40px]"
            : "h-9.5 w-9.5"
        }`}
      >
        <Globe aria-hidden="true" className="h-[18px] w-[18px] stroke-[1.75]" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("header.switchLanguageLabel")}
          className="absolute right-0 mt-2 w-44 rounded-2xl border border-[#E8DCC8] bg-white shadow-[0_16px_40px_rgba(44,29,19,0.12)] py-1.5 px-1.5 z-50 font-sans animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#806B57]">
            {t("header.switchLanguageLabel")}
          </div>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={lang === "en"}
            onClick={() => handleSelect("en")}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              lang === "en"
                ? "bg-[#FFF6E5] text-[#9A6612] font-semibold"
                : "text-[#2C1D13] hover:bg-[#FFF9EE]"
            }`}
          >
            <span>English (EN)</span>
            {lang === "en" && <Check className="h-3.5 w-3.5 text-[#C8891A]" />}
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={lang === "hi"}
            onClick={() => handleSelect("hi")}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              lang === "hi"
                ? "bg-[#FFF6E5] text-[#9A6612] font-semibold"
                : "text-[#2C1D13] hover:bg-[#FFF9EE]"
            }`}
          >
            <span>हिन्दी (HI)</span>
            {lang === "hi" && <Check className="h-3.5 w-3.5 text-[#C8891A]" />}
          </button>
        </div>
      )}
    </div>
  );
}
