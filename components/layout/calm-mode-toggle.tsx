"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, PauseCircle } from "lucide-react";
import {
  CALM_MODE_CHANGE_EVENT,
  CALM_MODE_COOKIE_NAME,
} from "@/lib/ambient-config";
import { useI18n } from "@/lib/i18n/client";

interface CalmModeToggleProps {
  initialCalmMode: boolean;
}

export function CalmModeToggle({ initialCalmMode }: CalmModeToggleProps) {
  const { t } = useI18n();
  const [calmMode, setCalmMode] = useState<boolean>(initialCalmMode);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const conn = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    const autoCalm =
      mq.matches ||
      Boolean(conn?.saveData) ||
      conn?.effectiveType === "2g" ||
      conn?.effectiveType === "slow-2g";

    const match = document.cookie.match(
      new RegExp(`(?:^|; )${CALM_MODE_COOKIE_NAME}=([^;]*)`)
    );
    if (match) {
      setCalmMode(decodeURIComponent(match[1]) === "1");
    } else if (autoCalm) {
      setCalmMode(true);
    }
  }, []);

  const handleToggle = () => {
    const next = !calmMode;
    setCalmMode(next);
    document.cookie = `${CALM_MODE_COOKIE_NAME}=${
      next ? "1" : "0"
    }; path=/; max-age=31536000; SameSite=Lax`;
    window.dispatchEvent(
      new CustomEvent(CALM_MODE_CHANGE_EVENT, { detail: { calm: next } })
    );
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={calmMode}
      aria-label={t("footer.calmModeAria")}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
        calmMode
          ? "border-[var(--primary)]/50 bg-[var(--accent)] text-[var(--foreground)]"
          : "border-[var(--border)] bg-[var(--card)]/75 text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:border-[var(--primary)]/40"
      }`}
    >
      {calmMode ? (
        <PauseCircle aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
      ) : (
        <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
      )}
      <span>{t("footer.calmMode")}</span>
      <span className="font-semibold text-[var(--foreground)]">
        {calmMode ? t("footer.calmModeOn") : t("footer.calmModeOff")}
      </span>
    </button>
  );
}
