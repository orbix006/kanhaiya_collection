import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getSevaCalendarData } from "@/lib/catalog/collections.server";
import { getPublishedSevaEvents } from "@/lib/data/seva-events";
import { SevaCalendarClient } from "@/components/seva-calendar/seva-calendar-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendar | Kanhaiya Collection",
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
    <main className="relative z-10 min-h-screen bg-transparent">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 space-y-12">
        {/* Clean Centered Editorial Header */}
        <header className="text-center">
          <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.22em] text-[#9E2A47]">
            UTSAV &amp; SEVA ALMANAC
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-[0.06em] text-[#2C1810] mt-2">
            CALENDAR
          </h1>
          <p className="font-devanagari text-sm text-[#9E2A47] tracking-normal mt-2">
            आओ ठाकुरजी करें श्रृंगार
          </p>
          <p className="font-sans text-sm text-[#2C1810]/70 max-w-xl mx-auto mt-3 leading-relaxed">
            Upcoming Ekadashis, festivals, and seasonal utsavs — compare event offers and plan your Thakur Ji shringar in one visit.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3 text-xs uppercase tracking-[0.14em]">
            <Link
              href="/shop"
              className="text-[#2C1810]/80 underline underline-offset-4 decoration-[#D49B38]/60 hover:text-[#9E2A47] transition-colors"
            >
              Browse Poshaks
            </Link>
            <span aria-hidden="true" className="text-[#D49B38]">
              ·
            </span>
            <Link
              href="/combos"
              className="text-[#2C1810]/80 underline underline-offset-4 decoration-[#D49B38]/60 hover:text-[#9E2A47] transition-colors"
            >
              Shringar Combos
            </Link>
          </div>
          <div className="border-b border-[#2C1810]/12 mt-10" />
        </header>

        {/* Minimal Editorial Almanac */}
        <section aria-label="Upcoming Utsavs and Seva Events" className="relative z-10 bg-transparent">
          <SevaCalendarClient events={events} />
        </section>

        {/* Borderless Daily Poshak Rhythm + Colour of the Day */}
        <section className="relative z-10 bg-transparent border-t border-[#2C1810]/12 pt-10 grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold tracking-wide text-[#2C1810]">
              When to Change Poshak
            </h2>
            <div className="divide-y divide-[#2C1810]/10">
              {calendar.dailySevaSchedule.map((slot) => (
                <div key={slot.timeSlot} className="py-3.5 first:pt-0 space-y-1">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9E2A47]">
                    {slot.timeSlot}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#2C1810]/80 leading-relaxed">
                    {slot.guidance}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold tracking-wide text-[#2C1810]">
              Shringar Colour of the Day
            </h2>
            <div className="divide-y divide-[#2C1810]/10">
              {calendar.shringarColorOfDay.map((row) => (
                <div
                  key={row.day}
                  className="py-2.5 first:pt-0 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <span className="font-medium text-[#2C1810]">{row.day}</span>
                  <span className="inline-flex items-center gap-2 text-[#2C1810]/75">
                    <span
                      className="h-3 w-3 rounded-full border border-[#2C1810]/25"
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
