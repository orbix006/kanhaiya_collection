import React from "react";
import { RevealOnScroll } from "@/components/ui/reveal-on-scroll";
import { isAmbientBgEnabled } from "@/lib/ambient-config";

export function BrandStatement() {
  return (
    <section
      aria-label="Kanhaiya Collection Brand Signature"
      className={`relative w-full h-[220px] sm:h-[320px] md:h-[400px] lg:h-[480px] flex items-center justify-center ${
        isAmbientBgEnabled() ? "ambient-band-ivory" : "bg-[#FFFFFF]"
      } select-none px-4 sm:px-6 md:px-8 overflow-hidden max-w-full`}
    >
      {/* Editorial Luxury Signature Typography */}
      <RevealOnScroll className="w-full flex items-center justify-center text-center pointer-events-none overflow-hidden max-w-full">
        <span
          className="font-serif font-normal md:font-medium text-[clamp(1.1rem,6vw,8.6rem)] leading-none tracking-[0.05em] sm:tracking-[0.08em] uppercase whitespace-nowrap select-none max-w-full inline-block"
          style={{
            color: "#C9A45C",
            opacity: 0.15,
          }}
        >
          KANHAIYA COLLECTION
        </span>
      </RevealOnScroll>
    </section>
  );
}

