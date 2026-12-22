import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ArrowRight, Sparkles, Clock } from "lucide-react";
import { getSevaCalendarData } from "@/lib/catalog/collections.server";
import { isAmbientBgEnabled } from "@/lib/ambient-config";
import { getServerI18n } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Seva Calendar & Daily Shringar Guide",
  description:
    "Explore daily Laddu Gopal seva timings, colour of the day suggestions, and upcoming festival collections.",
  alternates: {
    canonical: "/seva-calendar",
  },
};

export default async function SevaCalendarPage() {
  const [{ lang }, calendar] = await Promise.all([
    getServerI18n(),
    Promise.resolve(getSevaCalendarData()),
  ]);

  return (
    <main
      className={`min-h-screen py-10 sm:py-16 ${
        isAmbientBgEnabled() ? "bg-transparent" : "bg-transparent"
      }`}
    >
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-10">
        <header className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF4E8] border border-[#E6D8C0] px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-[#9E2A47]">
            <CalendarDays className="h-3.5 w-3.5 text-[#9E2A47]" />
            <span>Nitya Seva &amp; Utsav</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-medium text-[#2C1810]">
            {lang === "hi" ? "लड्डू गोपाल सेवा कैलेंडर" : "Laddu Gopal Seva Calendar"}
          </h1>
          <p className="text-sm sm:text-base text-[#261A14]">
            Daily poshak-changing rhythm, day-wise shringar colours, and upcoming festival offerings.
          </p>
        </header>

        {/* Daily Poshak Change Rhythm + Colour of the Day */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-[#E6D8C0] bg-white p-6 space-y-4">
            <h2 className="font-serif text-xl font-medium text-[#2C1810] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#9E2A47]" />
              <span>When to Change Poshak</span>
            </h2>
            <div className="space-y-3">
              {calendar.dailySevaSchedule.map((slot) => (
                <div key={slot.timeSlot} className="rounded-2xl bg-[#FFFFFF] border border-[#E6D8C0]/70 p-3.5 space-y-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#9E2A47]">
                    {slot.timeSlot}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#2C1810] leading-relaxed">
                    {lang === "hi" && slot.guidanceHi ? slot.guidanceHi : slot.guidance}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-[#E6D8C0] bg-white p-6 space-y-4">
            <h2 className="font-serif text-xl font-medium text-[#2C1810] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#9E2A47]" />
              <span>Shringar Colour of the Day</span>
            </h2>
            <div className="divide-y divide-[#E6D8C0]/60">
              {calendar.shringarColorOfDay.map((row) => (
                <div key={row.day} className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                  <span className="font-medium text-[#2C1810]">{row.day}</span>
                  <span className="inline-flex items-center gap-2 text-[#261A14]">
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

        {/* Upcoming Festivals (SAMPLE entries marked cleanly) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-medium text-[#2C1810]">
              Upcoming Festivals &amp; Utsav Seva
            </h2>
            <span className="text-[11px] font-mono text-[#261A14]">
              data/seva-calendar.json
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {calendar.festivals.map((fest) => (
              <article
                key={fest.id}
                className="rounded-2xl border border-[#E6D8C0] bg-white p-5 flex flex-col justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2">
                  {fest.SAMPLE && (
                    <span className="inline-block rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                      SAMPLE
                    </span>
                  )}
                  <h3 className="font-serif text-xl font-medium text-[#2C1810]">
                    {lang === "hi" && fest.nameHi ? fest.nameHi : fest.name}
                  </h3>
                  <p className="text-xs font-semibold text-[#9E2A47]">
                    {fest.dateLabel} • {fest.recommendedColor}
                  </p>
                  <p className="text-xs sm:text-sm text-[#261A14] leading-relaxed">
                    {fest.sevaTip}
                  </p>
                </div>

                <Link
                  href={`/collections/${fest.collectionSlug}`}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#2C1810] hover:bg-[#2C1810] text-white text-xs font-bold transition-colors"
                >
                  <span>{fest.ctaLabel || "Shop this festival"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
