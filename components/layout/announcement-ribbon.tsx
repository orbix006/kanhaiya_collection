"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { Announcement } from "@/lib/data/cms";
import { filterActiveAnnouncements } from "@/lib/offers/engine";
import { useI18n } from "@/lib/i18n/client";

interface AnnouncementRibbonProps {
  initialAnnouncements?: Announcement[];
}

export function AnnouncementRibbon({ initialAnnouncements }: AnnouncementRibbonProps) {
  const [mounted, setMounted] = useState<boolean>(false);
  const { lang } = useI18n();

  const [announcements, setAnnouncements] = useState<Announcement[]>(
    initialAnnouncements && initialAnnouncements.length > 0 ? initialAnnouncements : []
  );

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    if (initialAnnouncements) {
      setAnnouncements(initialAnnouncements);
    }
  }, [initialAnnouncements]);

  const activeAnnouncements = useMemo(() => {
    return filterActiveAnnouncements(announcements);
  }, [announcements]);

  useEffect(() => {
    if (currentIndex >= activeAnnouncements.length && activeAnnouncements.length > 0) {
      setCurrentIndex(0);
    }
  }, [activeAnnouncements.length, currentIndex]);

  useEffect(() => {
    if (!mounted || activeAnnouncements.length <= 1 || isPaused) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeAnnouncements.length);
    }, 4500);

    return () => clearInterval(interval);
  }, [mounted, activeAnnouncements.length, isPaused]);

  // Empty or inactive DB announcements -> render nothing cleanly (no empty bar, no reserved height)
  if (activeAnnouncements.length === 0) {
    return null;
  }

  const current =
    mounted && activeAnnouncements[currentIndex]
      ? activeAnnouncements[currentIndex]
      : activeAnnouncements[0];

  const localizedText =
    lang === "hi"
      ? current.text_hi?.trim() || current.text_en?.trim() || current.text
      : current.text_en?.trim() || current.text_hi?.trim() || current.text;

  const href = current.link?.trim() || null;

  const handlePrev = (e: React.MouseEvent) => {
    e.preventDefault();
    setCurrentIndex((prev) => (prev - 1 + activeAnnouncements.length) % activeAnnouncements.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.preventDefault();
    setCurrentIndex((prev) => (prev + 1) % activeAnnouncements.length);
  };

  return (
    <div
      role="region"
      aria-label="Store Announcements"
      className="relative z-50 w-full bg-gradient-to-r from-[#101E2E] via-[#172A40] to-[#101E2E] text-[#F8F5EF] border-b border-[#722F37]/40 py-1.5 px-3 sm:px-6 transition-all font-sans select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="container mx-auto max-w-7xl flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center shrink-0">
          {mounted && activeAnnouncements.length > 1 ? (
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous announcement"
              className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="w-5" />
          )}
        </div>

        <div className="flex-1 text-center min-w-0 px-1 sm:px-4">
          {href ? (
            href.startsWith("http") ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-[11px] sm:text-xs font-medium leading-snug tracking-wide text-[#F8F5EF] hover:text-[#F5CC7D] underline-offset-4 hover:underline break-words line-clamp-2 sm:line-clamp-1 transition-colors"
              >
                {localizedText}
              </a>
            ) : (
              <Link
                href={href}
                className="inline-block text-[11px] sm:text-xs font-medium leading-snug tracking-wide text-[#F8F5EF] hover:text-[#F5CC7D] underline-offset-4 hover:underline break-words line-clamp-2 sm:line-clamp-1 transition-colors"
              >
                {localizedText}
              </Link>
            )
          ) : (
            <p className="text-[11px] sm:text-xs font-medium leading-snug tracking-wide text-[#F8F5EF] break-words line-clamp-2 sm:line-clamp-1">
              {localizedText}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {mounted && activeAnnouncements.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setIsPaused(!isPaused)}
                aria-label={isPaused ? "Resume auto-rotation" : "Pause auto-rotation"}
                className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title={isPaused ? "Resume rotation" : "Pause rotation"}
              >
                {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next announcement"
                className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <div className="w-5" />
          )}
        </div>
      </div>
    </div>
  );
}
