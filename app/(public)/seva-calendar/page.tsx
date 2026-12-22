import React from "react";
import type { Metadata } from "next";
import { CalendarDays, Clock, Sparkles } from "lucide-react";
import { getSevaCalendarData } from "@/lib/catalog/collections.server";
import { getPublishedSevaEvents } from "@/lib/data/seva-events";
import { SevaCalendarClient } from "@/components/seva-calendar/seva-calendar-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Annual Utsav & Seva Calendar | Kanhaiya Collection",
  description:
    "Browse upcoming Ekadashis, Janmashtami, Radhashtami, Durga Puja, and Diwali utsavs with shringar recommendations and festive offers.",
  alternates: {
    canonical: "/seva-calendar",
  },
};

export default async function SevaCalendarPage() {
  const [events, calendar] = await Promise.all([
    getPublishedSevaEvents(),
    Promise.resolve(getSevaCalendarData()),
  ]);

  return (
    <main className="relative z-10 min-h-screen py-10 sm:py-14 bg-transparent">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
        <header className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF8] border border-[#D49B38]/45 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-[#9E2A47]">
            <CalendarDays className="h-3.5 w-3.5 text-[#9E2A47]" />
            <span>Nitya Seva &amp; Annual Utsav</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-semibold text-[#2C1810]">
            Annual Utsav &amp; Seva Calendar
          </h1>
          <p className="font-devanagari text-sm text-[#9E2A47] tracking-normal">
            आओ ठाकुरजी करें श्रृंगार
          </p>
          <p className="text-sm sm:text-base text-[#2C1810]/80">
            Explore every upcoming Ekadashi, festival, and seasonal utsav — compare event offers and plan your Thakur Ji shringar in one visit.
          </p>
        </header>

        {/* Interactive Supabase-Powered Annual Calendar */}
        <section aria-label="Upcoming Utsavs and Seva Events" className="relative z-10 bg-transparent">
          <SevaCalendarClient events={events} />
        </section>

        {/* Daily Poshak Change Rhythm + Colour of the Day Reference */}
        <section className="relative z-10 bg-transparent grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          <div className="rounded-3xl border border-[#D49B38]/35 bg-[#FFFDF8] p-6 space-y-4 shadow-xs">
            <h2 className="font-serif text-xl font-semibold text-[#2C1810] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#9E2A47]" />
              <span>When to Change Poshak</span>
            </h2>
            <div className="space-y-3">
              {calendar.dailySevaSchedule.map((slot) => (
                <div
                  key={slot.timeSlot}
                  className="rounded-2xl bg-[#FAF4E8]/70 border border-[#D49B38]/30 p-3.5 space-y-1"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#9E2A47]">
                    {slot.timeSlot}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#2C1810] leading-relaxed">
                    {slot.guidance}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-[#D49B38]/35 bg-[#FFFDF8] p-6 space-y-4 shadow-xs">
            <h2 className="font-serif text-xl font-semibold text-[#2C1810] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#9E2A47]" />
              <span>Shringar Colour of the Day</span>
            </h2>
            <div className="divide-y divide-[#D49B38]/25">
              {calendar.shringarColorOfDay.map((row) => (
                <div
                  key={row.day}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <span className="font-medium text-[#2C1810]">{row.day}</span>
                  <span className="inline-flex items-center gap-2 text-[#2C1810]/80">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-[#2C1810]/25"
                      style={{ backgroundColor: row.swatch }}
                    />
                    <span>{row.color}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
