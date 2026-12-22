"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Copy,
  Sparkles,
  Tag,
} from "lucide-react";
import {
  getSevaEventTypeLabel,
  resolveEventShopHref,
  type SevaEvent,
} from "@/lib/data/seva-events-types";

interface SevaCalendarClientProps {
  events: SevaEvent[];
}

const MONTH_FILTERS = [
  { value: "upcoming", label: "All Upcoming" },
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
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Multi-Event Planner Banner */}
      <div className="rounded-2xl border border-[#D49B38]/40 bg-[#FFFDF8] px-4 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-[#2C1810]">
          <Sparkles className="h-4 w-4 text-[#9E2A47] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong className="font-semibold">Plan ahead &amp; save</strong> — combine orders for upcoming utsavs in one visit.
          </span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/shop"
            className="text-xs font-semibold text-[#9E2A47] hover:text-[#2C1810] underline underline-offset-4 decoration-[#D49B38]"
          >
            Browse Poshaks
          </Link>
          <span className="text-[#D49B38]">•</span>
          <Link
            href="/combos"
            className="text-xs font-semibold text-[#9E2A47] hover:text-[#2C1810] underline underline-offset-4 decoration-[#D49B38]"
          >
            Shringar Combos
          </Link>
        </div>
      </div>

      {/* Month & Type Filters */}
      <div className="rounded-2xl border border-[#D49B38]/35 bg-[#FFFDF8] p-4 space-y-3 shadow-xs">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {MONTH_FILTERS.map((m) => {
            const active = monthFilter === m.value;
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => setMonthFilter(m.value)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "bg-[#2C1810] text-[#FAF4E8]"
                    : "bg-[#FAF4E8] text-[#2C1810] hover:bg-[#D49B38]/20"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D49B38]/25">
          {TYPE_FILTERS.map((t) => {
            const active = typeFilter === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setTypeFilter(t.value)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#9E2A47] text-[#FAF4E8] border-[#9E2A47]"
                    : "bg-white text-[#2C1810] border-[#D49B38]/40 hover:border-[#9E2A47]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Event Cards Grid */}
      {filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-[#D49B38]/40 bg-[#FFFDF8] p-8 text-center space-y-3 shadow-xs">
          <CalendarDays className="h-8 w-8 text-[#D49B38] mx-auto" />
          <h3 className="font-serif text-xl font-semibold text-[#2C1810]">
            No Events Found for This Filter
          </h3>
          <p className="text-xs sm:text-sm text-[#2C1810]/75 max-w-md mx-auto">
            Try switching to &ldquo;All Upcoming&rdquo; or another month, or explore our handcrafted Thakur Ji Poshak &amp; Shringar collections directly.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
            {monthFilter !== "upcoming" || typeFilter !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setMonthFilter("upcoming");
                  setTypeFilter("all");
                }}
                className="px-4 py-2 rounded-xl border border-[#D49B38] text-xs font-semibold text-[#2C1810] hover:bg-[#FAF4E8] cursor-pointer"
              >
                Show All Upcoming
              </button>
            ) : null}
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2C1810] text-[#FAF4E8] text-xs font-semibold hover:bg-[#3E2216]"
            >
              <span>Explore All Poshaks</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#D49B38]" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEvents.map((ev) => {
            const badge = formatDateBadge(ev.event_date);
            const countdown = getCountdownLabel(ev.event_date, ev.end_date, todayIso);
            const shopHref = resolveEventShopHref(ev.linked_collection_slug);
            const isCopied = copiedId === ev.id;

            return (
              <article
                key={ev.id}
                className={`rounded-2xl border bg-[#FFFDF8] p-5 flex flex-col justify-between gap-4 shadow-xs transition-all hover:shadow-md ${
                  ev.is_featured
                    ? "border-[#D49B38] ring-1 ring-[#D49B38]/30"
                    : "border-[#D49B38]/35"
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row: Date Badge + Countdown + Type */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex flex-col items-center justify-center w-12 h-12 rounded-xl bg-[#FAF4E8] border border-[#D49B38]/50 shrink-0">
                        <span className="font-serif text-base font-bold text-[#2C1810] leading-none">
                          {badge.day}
                        </span>
                        <span className="text-[10px] font-bold tracking-wider text-[#9E2A47] mt-0.5">
                          {badge.month}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#9E2A47]">
                          {getSevaEventTypeLabel(ev.event_type)}
                        </span>
                        <span className="text-xs font-medium text-[#2C1810]/70">
                          {countdown}
                        </span>
                      </div>
                    </div>

                    {ev.is_featured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F6C463]/25 border border-[#D49B38]/50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#2C1810]">
                        Featured
                      </span>
                    )}
                  </div>

                  {/* Title & Short Note */}
                  <div className="space-y-1.5">
                    <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#2C1810] leading-snug">
                      {ev.title}
                    </h3>
                    {ev.short_note && (
                      <p className="text-xs sm:text-sm text-[#2C1810]/80 leading-relaxed">
                        {ev.short_note}
                      </p>
                    )}
                  </div>

                  {/* Discount Highlight + Copy Code */}
                  {(ev.discount_label || ev.discount_code) && (
                    <div className="rounded-xl border border-[#9E2A47]/25 bg-[#FAF4E8] p-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {ev.discount_label && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#9E2A47] px-2.5 py-0.5 text-[11px] font-bold text-[#FAF4E8]">
                            <Tag className="h-3 w-3 text-[#F6C463]" />
                            {ev.discount_label}
                          </span>
                        )}
                        {ev.discount_code && (
                          <button
                            type="button"
                            onClick={() => handleCopyCode(ev.id, ev.discount_code!)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D49B38]/60 bg-[#FFFDF8] px-2.5 py-1 text-[11px] font-mono font-bold text-[#2C1810] hover:bg-[#F6C463]/20 transition-colors cursor-pointer"
                          >
                            <span>{ev.discount_code}</span>
                            {isCopied ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3 text-[#9E2A47]" />
                            )}
                          </button>
                        )}
                      </div>
                      {ev.offer_valid_until && (
                        <p className="text-[11px] text-[#2C1810]/70">
                          Valid till {formatReadableDate(ev.offer_valid_until)}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Shop CTA */}
                <Link
                  href={shopHref}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#2C1810] hover:bg-[#3E2216] text-[#FAF4E8] text-xs font-semibold transition-colors"
                >
                  <span>Shop for this Event</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#D49B38]" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
