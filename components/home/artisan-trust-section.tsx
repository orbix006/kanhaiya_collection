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
      className="w-full bg-[#F8F5EF] border-y border-[#C5A46D]/40 py-16 sm:py-20"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Editorial Header */}
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-[11px] sm:text-xs font-sans font-medium tracking-[0.2em] uppercase text-[#722F37]">
            FOR YOUR MANDIR, FOR EVERY SEVA
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#172A40] mt-2">
            Crafted with Devotion
          </h2>
          <div
            aria-hidden="true"
            className="w-10 h-px bg-[#C5A46D] mx-auto mt-4"
          />
        </div>

        {/* Minimalist 4-Column Center-Stacked Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-0 mt-14 lg:divide-x lg:divide-[#C5A46D]/25">
          {TRUST_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="flex flex-col items-center text-center lg:px-6"
              >
                <div className="w-11 h-11 rounded-full border border-[#C5A46D]/50 flex items-center justify-center text-[#C5A46D]">
                  <Icon className="w-5 h-5 stroke-[1.5]" aria-hidden="true" />
                </div>

                <h3 className="font-serif text-lg sm:text-xl font-medium text-[#172A40] mt-4">
                  {pillar.title}
                </h3>

                <p className="font-sans text-sm text-[#292929]/80 leading-relaxed mt-2 max-w-[240px] mx-auto">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
