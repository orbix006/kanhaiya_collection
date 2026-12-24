"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";
import {
  getSevaEventTypeLabel,
  resolveEventCampaignHref,
  type SevaEvent,
} from "@/lib/data/seva-events-types";

interface SevaCalendarClientProps {
  events: SevaEvent[];
}

const MONTH_FILTERS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "1", label: "Jan" },
  { value: "2", label: "Feb" },
  { value: "3", label: "Mar" },
  { value: "4", label: "Apr" },
  { value: "5", label: "May" },
  { value: "6", label: "Jun" },
  { value: "7", label: "Jul" },
  { value: "8", label: "Aug" },
  { value: "9", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
];

const TYPE_FILTERS = [
  { value: "all", label: "All" },
  { value: "ekadashi", label: "Ekadashi" },
  { value: "major_festival", label: "Major Festivals" },
  { value: "puja", label: "Puja" },
  { value: "utsav", label: "Utsav" },
  { value: "seasonal", label: "Seasonal" },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateBadge(dateStr: string): { day: string; month: string } {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return { day: "--", month: "---" };
  return {
    day: String(dt.getDate()).padStart(2, "0"),
    month: dt.toLocaleDateString("en-IN", { month: "short" }).toUpperCase(),
  };
}

function getCountdownLabel(
  startDate: string,
  endDate: string | null,
  todayIso: string
): string {
  if (endDate && startDate <= todayIso && endDate >= todayIso) {
    return "Ongoing";
  }
  if (startDate === todayIso) return "Today";

  const start = new Date(`${startDate}T00:00:00`).getTime();
  const today = new Date(`${todayIso}T00:00:00`).getTime();
  const diffDays = Math.round((start - today) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return "Tomorrow";
  if (diffDays > 1) return `In ${diffDays} days`;
  return "Completed";
}

function formatReadableDate(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function SevaCalendarClient({ events }: SevaCalendarClientProps) {
  const [monthFilter, setMonthFilter] = useState<string>("upcoming");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayIso(), []);

  const filteredEvents = useMemo(() => {
    return events
      .filter((ev) => {
        const effectiveEnd = ev.end_date || ev.event_date;
        if (monthFilter === "upcoming") {
          if (effectiveEnd < todayIso) return false;
        } else {
          const m = Number(ev.event_date.slice(5, 7));
          if (m !== Number(monthFilter)) return false;
        }
        if (typeFilter !== "all" && ev.event_type !== typeFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
  }, [events, monthFilter, typeFilter, todayIso]);

  const handleCopyCode = async (eventId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(eventId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === eventId ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="space-y-8">
      {/* Minimal Borderless Filter Bar */}
      <div className="space-y-4">
        {/* Row 1: Months */}
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-[#2C1810]/12">
          {MONTH_FILTERS.map((m) => {
            const active = monthFilter === m.value;
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => setMonthFilter(m.value)}
                className={`text-xs sm:text-sm pb-2 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "text-[#2C1810] font-semibold border-[#2C1810]"
                    : "text-[#2C1810]/55 hover:text-[#2C1810] border-transparent"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Row 2: Event Type */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {TYPE_FILTERS.map((t) => {
            const active = typeFilter === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setTypeFilter(t.value)}
                className={`text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                  active
                    ? "text-[#9E2A47] font-semibold underline underline-offset-4 decoration-[#D49B38]"
                    : "text-[#2C1810]/55 hover:text-[#2C1810]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editorial Almanac List / Empty State */}
      {filteredEvents.length === 0 ? (
        <div className="py-12 text-center space-y-3 border-y border-[#2C1810]/12">
          <h3 className="font-serif text-xl font-semibold text-[#2C1810]">
            No Events Scheduled for This Selection
          </h3>
          <p className="text-xs sm:text-sm text-[#2C1810]/70 max-w-md mx-auto">
            Switch to Upcoming or another month, or browse our handcrafted Thakur Ji Poshak &amp; Shringar offerings.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-4 text-xs uppercase tracking-[0.14em]">
            {(monthFilter !== "upcoming" || typeFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setMonthFilter("upcoming");
                  setTypeFilter("all");
                }}
                className="text-[#9E2A47] font-semibold underline underline-offset-4 decoration-[#D49B38]/60 hover:text-[#2C1810] cursor-pointer"
              >
                Show Upcoming
              </button>
            )}
            <Link
              href="/shop"
              className="text-[#2C1810] font-semibold underline underline-offset-4 decoration-[#D49B38]/60 hover:text-[#9E2A47]"
            >
              Explore All Poshaks
            </Link>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#2C1810]/12 border-t border-b border-[#2C1810]/12">
          {filteredEvents.map((ev) => {
            const badge = formatDateBadge(ev.event_date);
            const countdown = getCountdownLabel(ev.event_date, ev.end_date, todayIso);
            const campaignHref = resolveEventCampaignHref(ev.campaign_url);
            const ctaLabel = ev.campaign_label?.trim() || "Explore Campaign";
            const isExternalCta = Boolean(campaignHref && /^https?:\/\//i.test(campaignHref));
            const isCopied = copiedId === ev.id;

            return (
              <article
                key={ev.id}
                className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-5 min-w-0">
                  {/* Almanac Date Column */}
                  <div className="w-14 shrink-0 pt-0.5 text-left">
                    <div className="font-serif text-2xl font-semibold text-[#2C1810] leading-none">
                      {badge.day}
                    </div>
                    <div className="text-[10px] font-bold tracking-[0.16em] text-[#9E2A47] mt-1">
                      {badge.month}
                    </div>
                    <div className="text-[11px] text-[#2C1810]/55 mt-1">
                      {countdown}
                    </div>
                  </div>

                  {/* Details Column */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9E2A47]">
                        {getSevaEventTypeLabel(ev.event_type)}
                      </span>
                      {ev.is_featured && (
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D49B38]">
                          · Featured
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#2C1810] leading-snug">
                      {ev.title}
                    </h3>

                    {ev.short_note && (
                      <p className="text-xs sm:text-sm text-[#2C1810]/75 leading-relaxed max-w-2xl">
                        {ev.short_note}
                      </p>
                    )}

                    {(ev.discount_label || ev.discount_code) && (
                      <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
                        {ev.discount_label && (
                          <span className="font-semibold text-[#9E2A47]">
                            {ev.discount_label}
                          </span>
                        )}
                        {ev.discount_code && (
                          <button
                            type="button"
                            onClick={() => handleCopyCode(ev.id, ev.discount_code!)}
                            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#2C1810] border-b border-[#D49B38] hover:text-[#9E2A47] cursor-pointer"
                          >
                            <span>Code: {ev.discount_code}</span>
                            {isCopied ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3 text-[#9E2A47]" />
                            )}
                          </button>
                        )}
                        {ev.offer_valid_until && (
                          <span className="text-[11px] text-[#2C1810]/55">
                            Valid till {formatReadableDate(ev.offer_valid_until)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Campaign / Coming Soon */}
                <div className="sm:shrink-0 pl-19 sm:pl-0">
                  {campaignHref ? (
                    isExternalCta ? (
                      <a
                        href={campaignHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] font-semibold text-[#2C1810] hover:text-[#9E2A47] underline underline-offset-4 decoration-[#D49B38]/60 transition-colors whitespace-nowrap"
                      >
                        <span>{ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <Link
                        href={campaignHref}
                        className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] font-semibold text-[#2C1810] hover:text-[#9E2A47] underline underline-offset-4 decoration-[#D49B38]/60 transition-colors whitespace-nowrap"
                      >
                        <span>{ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )
                  ) : (
                    <span className="inline-flex items-center text-xs uppercase tracking-[0.14em] font-semibold text-[#2C1810]/45 whitespace-nowrap select-none">
                      Coming Soon
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
