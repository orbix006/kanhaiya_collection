import React from "react";
import Link from "next/link";
import { ArrowRight, Ruler } from "lucide-react";
import { GOPAL_JI_PRESET_SIZES } from "@/lib/catalog/poshak-sizes";

export function DeitySizeStrip() {
  return (
    <section
      aria-label="Shop by Standard Poshak Size"
      className="w-full bg-[#F8F5EF] border-b border-[#E5DDD0]/60 py-12 sm:py-16"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-8 sm:mb-10">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#722F37]">
            <Ruler className="h-3.5 w-3.5 text-[#722F37]" aria-hidden="true" />
            <span>THAKUR JI POSHAK SIZE GUIDE</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#172A40] leading-tight">
            What size is your Thakur Ji?
          </h2>

          <p className="text-xs sm:text-sm text-[#292929] font-sans">
            Select your Gopal Ji size (0 No. – 10 No.) to browse tailored attire, or open our interactive Size Finder.
          </p>
        </div>

        {/* Enlarged Thumb-Friendly Size Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 max-w-4xl mx-auto">
          {GOPAL_JI_PRESET_SIZES.map((size) => (
            <Link
              key={size}
              href={`/shop?category=poshak&size=${encodeURIComponent(size)}`}
              className="min-w-[100px] sm:min-w-[116px] py-3.5 px-4 inline-flex items-center justify-center rounded-sm border border-[#C5A46D]/45 bg-white text-[#172A40] text-sm sm:text-base font-medium font-sans shadow-2xs hover:bg-[#172A40] hover:text-[#F8F5EF] hover:border-[#172A40] hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#172A40] transition-all duration-200"
            >
              {size}
            </Link>
          ))}
        </div>

        {/* Prominent Size Finder CTA */}
        <div className="mt-7 sm:mt-8 flex justify-center">
          <Link
            href="/size-finder"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#172A40] hover:bg-[#101E2E] text-[#F8F5EF] px-7 py-3.5 text-xs sm:text-sm font-sans font-semibold uppercase tracking-wider shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
          >
            <Ruler className="h-4 w-4" aria-hidden="true" />
            <span>Size Finder</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
