import React from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Tag } from "lucide-react";
import {
  getSevaEventTypeLabel,
  resolveEventShopHref,
  type SevaEvent,
} from "@/lib/data/seva-events";

interface UpcomingUtsavsStripProps {
  events: SevaEvent[];
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortBadge(dateStr: string) {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return { day: "--", month: "---" };
  return {
    day: String(dt.getDate()).padStart(2, "0"),
    month: dt.toLocaleDateString("en-IN", { month: "short" }).toUpperCase(),
  };
}

export function UpcomingUtsavsStrip({ events }: UpcomingUtsavsStripProps) {
  const todayIso = getTodayIso();
  const upcoming = events
    .filter((ev) => (ev.end_date || ev.event_date) >= todayIso)
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
    .slice(0, 3);

  return (
    <section
      aria-label="Upcoming Utsavs"
      className="relative z-10 py-10 sm:py-14 bg-transparent border-b border-[#D49B38]/25"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#9E2A47]">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Annual Seva Calendar</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#2C1810] mt-1">
              Upcoming Utsavs &amp; Offers
            </h2>
          </div>

          <Link
            href="/seva-calendar"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#9E2A47] hover:text-[#2C1810] underline underline-offset-4 decoration-[#D49B38] shrink-0"
          >
            <span>View Full Calendar</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-[#D49B38]/35 bg-[#FFFDF8] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <p className="font-serif text-lg font-semibold text-[#2C1810]">
                Plan Your Thakur Ji Shringar Year-Round
              </p>
              <p className="text-xs sm:text-sm text-[#2C1810]/75">
                Explore daily shringar colours, Ekadashi reminders, and upcoming festival collections.
              </p>
            </div>
            <Link
              href="/seva-calendar"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2C1810] text-[#FAF4E8] text-xs font-semibold hover:bg-[#3E2216] shrink-0"
            >
              <span>Open Seva Calendar</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#D49B38]" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {upcoming.map((ev) => {
              const badge = formatShortBadge(ev.event_date);
              return (
                <article
                  key={ev.id}
                  className="rounded-2xl border border-[#D49B38]/35 bg-[#FFFDF8] p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex flex-col items-center justify-center w-11 h-11 rounded-xl bg-[#FAF4E8] border border-[#D49B38]/50 shrink-0">
                          <span className="font-serif text-sm font-bold text-[#2C1810] leading-none">
                            {badge.day}
                          </span>
                          <span className="text-[9px] font-bold tracking-wider text-[#9E2A47] mt-0.5">
                            {badge.month}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#9E2A47]">
                          {getSevaEventTypeLabel(ev.event_type)}
                        </span>
                      </div>

                      {ev.discount_label && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#9E2A47] px-2.5 py-0.5 text-[10px] font-bold text-[#FAF4E8]">
                          <Tag className="h-2.5 w-2.5 text-[#F6C463]" />
                          {ev.discount_label}
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-lg font-semibold text-[#2C1810] leading-snug">
                      {ev.title}
                    </h3>
                    {ev.short_note && (
                      <p className="text-xs text-[#2C1810]/75 line-clamp-2">
                        {ev.short_note}
                      </p>
                    )}
                  </div>

                  <Link
                    href={resolveEventShopHref(ev.linked_collection_slug)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2C1810] hover:text-[#9E2A47] transition-colors"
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
    </section>
  );
}
