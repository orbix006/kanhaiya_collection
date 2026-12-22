import React from "react";
import { Ruler } from "lucide-react";
import { SizeFinderWizard } from "@/components/tools/size-finder-wizard";

export function DeitySizeStrip() {
  return (
    <section
      id="size-finder"
      aria-label="Laddu Gopal Size Finder"
      className="w-full bg-transparent border-b border-[#E6D8C0]/60 py-12 sm:py-16"
    >
      <div className="container mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-8 sm:mb-10">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#9E2A47]">
            <Ruler className="h-3.5 w-3.5 text-[#9E2A47]" aria-hidden="true" />
            <span>THAKUR JI POSHAK SIZE GUIDE</span>
          </div>

          <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#2C1810] leading-[1.18]">
            Laddu Gopal Size Finder
          </h2>

          <p className="text-xs sm:text-sm text-[#261A14] font-sans">
            Find your Gopal Ji&apos;s exact size (0 No. to 10 No. / 4&quot; to 20&quot;) in 3 simple steps and browse matching poshaks immediately.
          </p>
        </div>

        <SizeFinderWizard />
      </div>
    </section>
  );
}
