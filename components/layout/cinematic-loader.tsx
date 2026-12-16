"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const INTRO_COMPLETE_EVENT = "kc-intro-complete";
const EXIT_START_MS = 2400;
const COMPLETE_MS = 3000;
const REDUCED_EXIT_MS = 250;
const REDUCED_COMPLETE_MS = 500;

declare global {
  interface Window {
    __kcIntroActive?: boolean;
  }
}

/**
 * Module-level flag scoped to the current browser document instance.
 * True across client-side SPA route transitions & back/forward history,
 * false on initial entry, browser refresh, and new browser sessions.
 */
let hasPlayedForDocumentLoad = false;

export function CinematicLoader() {
  const pathname = usePathname();
  const isAdminRoute = Boolean(pathname?.startsWith("/admin"));

  const [dismissed, setDismissed] = useState<boolean>(() => hasPlayedForDocumentLoad);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (isAdminRoute) {
      window.__kcIntroActive = false;
      return;
    }

    if (hasPlayedForDocumentLoad) {
      window.__kcIntroActive = false;
      setDismissed(true);
      return;
    }

    hasPlayedForDocumentLoad = true;
    window.__kcIntroActive = true;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const exitDelay = prefersReducedMotion ? REDUCED_EXIT_MS : EXIT_START_MS;
    const doneDelay = prefersReducedMotion ? REDUCED_COMPLETE_MS : COMPLETE_MS;

    // Align React exit timing with initial CSS paint so total visible duration stays ~3.0s
    let elapsedSinceResponse = 0;
    try {
      const navEntry = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      if (navEntry && Number.isFinite(navEntry.responseEnd) && navEntry.responseEnd > 0) {
        elapsedSinceResponse = Math.max(
          0,
          Math.min(1200, performance.now() - navEntry.responseEnd)
        );
      }
    } catch {
      elapsedSinceResponse = 0;
    }

    const effectiveExitDelay = Math.max(
      prefersReducedMotion ? 150 : 1200,
      exitDelay - elapsedSinceResponse
    );
    const effectiveDoneDelay = Math.max(
      effectiveExitDelay + (prefersReducedMotion ? 220 : 580),
      doneDelay - elapsedSinceResponse
    );

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    if (!prefersReducedMotion) {
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }

    const exitTimer = window.setTimeout(() => {
      setIsExiting(true);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    }, effectiveExitDelay);

    const completeTimer = window.setTimeout(() => {
      window.__kcIntroActive = false;
      window.dispatchEvent(new CustomEvent(INTRO_COMPLETE_EVENT));
      setDismissed(true);
    }, effectiveDoneDelay);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(completeTimer);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.__kcIntroActive = false;
    };
  }, [isAdminRoute]);

  if (isAdminRoute || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Kanhaiya Collection"
      aria-hidden={isExiting ? true : undefined}
      className={`kc-intro-root fixed inset-0 z-[120] flex items-center justify-center overflow-hidden select-none px-4 ${
        isExiting ? "kc-intro-exiting pointer-events-none" : "pointer-events-auto"
      }`}
    >
      {/* Stage 0.0-0.6s: Deep tilak maroon atmosphere */}
      <div
        aria-hidden="true"
        className="kc-intro-bg-maroon absolute inset-0"
      />

      {/* Stage 0.1-0.9s: Emergence into warm ivory & temple-gold atmosphere */}
      <div
        aria-hidden="true"
        className="kc-intro-bg-ivory absolute inset-0"
      />

      {/* Subtle sacred jaali texture & centered golden aura behind crest */}
      <div
        aria-hidden="true"
        className="ambient-layer-jaali pointer-events-none absolute inset-0 opacity-[0.03]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="kc-intro-gold-aura w-[340px] h-[340px] sm:w-[520px] sm:h-[520px] rounded-full" />
      </div>

      {/* Central Brand Stage */}
      <div className="kc-intro-stage relative z-10 flex flex-col items-center text-center max-w-2xl w-full px-2">
        {/* Stage 0.6-1.5s: KC Brand Crest Illumination + Scale + Gold Light Sweep */}
        <div className="kc-intro-logo-wrap relative flex items-center justify-center">
          {/* Outer subtle temple-gold ring halo */}
          <div
            aria-hidden="true"
            className="kc-intro-ring absolute -inset-3 sm:-inset-3.5 rounded-full border border-[#C99A32]/55"
          />

          {/* Pure Ivory / White Crest Medallion framing official KC monogram */}
          <div className="relative h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32 rounded-full bg-[#FFFFFF] border-2 border-[#C99A32]/75 shadow-[0_18px_54px_rgba(91,16,37,0.22),0_0_48px_rgba(201,154,50,0.34)] p-2.5 sm:p-3 flex items-center justify-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Kanhaiya Collection"
              width={128}
              height={128}
              decoding="sync"
              fetchPriority="high"
              className="h-full w-full object-contain relative z-10"
            />
            {/* Refined oblique champagne-gold light sweep */}
            <div
              aria-hidden="true"
              className="kc-intro-sheen pointer-events-none absolute inset-0 z-20"
            />
          </div>
        </div>

        {/* Stage 1.5-2.4s: Restrained Devotional Golden Motif */}
        <div
          aria-hidden="true"
          className="kc-intro-motif mt-6 sm:mt-7 flex items-center justify-center gap-2.5 w-44 sm:w-56"
        >
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#C99A32]/75 to-[#C99A32]" />
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 text-[#C99A32] shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M12 3 L15 9 L21 12 L15 15 L12 21 L9 15 L3 12 L9 9 Z" />
          </svg>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#C99A32]/75 to-[#C99A32]" />
        </div>

        {/* Brand Name: KANHAIYA COLLECTION */}
        <p className="kc-intro-title mt-4 sm:mt-5 font-serif text-[17px] min-[380px]:text-xl sm:text-3xl md:text-[2.15rem] font-semibold uppercase text-[#5B1025] leading-tight">
          KANHAIYA COLLECTION
        </p>

        {/* Tagline: SACRED DEVOTION & CRAFT */}
        <p className="kc-intro-subtitle mt-2 font-sans text-[10px] sm:text-xs font-semibold uppercase tracking-[0.26em] text-[#AE8128]">
          SACRED DEVOTION &amp; CRAFT
        </p>
      </div>
    </div>
  );
}
