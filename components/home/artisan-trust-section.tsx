import React from "react";
import {
  ShieldCheck,
  Sparkles,
  MessageSquare,
  PackageCheck,
} from "lucide-react";

const TRUST_PILLARS = [
  {
    icon: Sparkles,
    title: "Handcrafted Artistry",
    description:
      "Curated devotional garments, mukuts, and Chitrapatt crafted by skilled Indian karigars.",
  },
  {
    icon: ShieldCheck,
    title: "Secure Razorpay Checkout",
    description:
      "Verified server-side pricing with UPI, cards, and net banking protected by Razorpay.",
  },
  {
    icon: MessageSquare,
    title: "Direct WhatsApp Assistance",
    description:
      "Personal sizing help, custom Chitrapatt framing, and pan-India dispatch support.",
  },
  {
    icon: PackageCheck,
    title: "Careful Packaging",
    description:
      "Multi-layer cushioned dispatch from our Howrah studio to keep delicate shringar safe.",
  },
];

export function ArtisanTrustSection() {
  return (
    <section
      aria-label="Crafted with Devotion — Store Trust Pillars"
      className="w-full bg-[#326080] text-[#FFF1E7] py-14 sm:py-16"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top Header Line (Single Horizontal Row on Desktop, Wraps Cleanly on Mobile) */}
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 pb-8 border-b border-[#FFF1E7]/20">
          <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#FFF1E7]">
            Crafted with Devotion
          </h2>
          <span className="text-xs sm:text-sm font-sans font-medium tracking-widest text-[#B5D2E6] uppercase">
            FOR YOUR MANDIR, FOR EVERY SEVA.
          </span>
        </div>

        {/* 4-Column Borderless Trust Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 mt-10">
          {TRUST_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="flex items-start gap-4 text-left">
                <div className="w-11 h-11 rounded-full border border-[#FFF1E7]/50 flex items-center justify-center shrink-0 text-[#FFF1E7]">
                  <Icon className="h-5 w-5 stroke-[1.5]" aria-hidden="true" />
                </div>

                <div className="min-w-0">
                  <h3 className="text-lg font-serif font-medium text-[#FFF1E7] leading-snug">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[#B5D2E6]/90 font-sans leading-relaxed mt-1">
                    {pillar.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
