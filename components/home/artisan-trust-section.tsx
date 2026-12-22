import React from "react";

interface AtelierPillar {
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  whatsappHref?: string;
}

const ATELIER_PILLARS: AtelierPillar[] = [
  {
    index: "01",
    eyebrow: "KARIGARI",
    title: "Handcrafted in Small Batches",
    description:
      "Every poshak, mukut, and Chitrapatt is hand-finished by skilled Indian artisans using rich textiles, zari, and delicate gota work.",
  },
  {
    index: "02",
    eyebrow: "BESPOKE FIT",
    title: "Personal Sizing Guidance",
    description:
      "Unsure of your Thakur Ji’s measurement or custom frame size? Connect directly with our studio on WhatsApp before you order.",
    whatsappHref: "https://wa.me/918240262142",
  },
  {
    index: "03",
    eyebrow: "STUDIO DISPATCH",
    title: "Cushioned Pan-India Delivery",
    description:
      "Packed in multi-layer protective boxes at our Howrah studio so delicate mukuts, shringar, and frames arrive pristine.",
  },
  {
    index: "04",
    eyebrow: "SAFE PAYMENTS",
    title: "Seamless & Protected Checkout",
    description:
      "Pay effortlessly via UPI, cards, or net banking through Razorpay with instant order confirmation and tracking.",
  },
];

export function ArtisanTrustSection() {
  return (
    <section
      aria-label="Kanhaiya Collection Heritage Atelier Standards"
      className="w-full bg-transparent border-y border-[#D49B38]/35 py-12 sm:py-16"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-0 lg:divide-x lg:divide-[#D49B38]/30">
          {ATELIER_PILLARS.map((pillar) => (
            <div
              key={pillar.index}
              className="flex flex-col items-start text-left lg:px-8 first:lg:pl-0 last:lg:pr-0"
            >
              <div className="flex items-baseline gap-2.5">
                <span className="font-serif text-lg italic text-[#D49B38]">
                  {pillar.index}
                </span>
                <span className="text-[11px] font-sans font-medium tracking-[0.18em] uppercase text-[#9E2A47]">
                  · {pillar.eyebrow}
                </span>
              </div>

              <h3 className="font-serif text-xl sm:text-2xl font-medium text-[#2C1810] mt-2 leading-snug">
                {pillar.title}
              </h3>

              <p className="font-sans text-sm leading-relaxed text-[#261A14]/80 mt-2.5">
                {pillar.description}
                {pillar.whatsappHref && (
                  <>
                    {" "}
                    <a
                      href={pillar.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block font-medium text-[#9E2A47] hover:text-[#2C1810] underline underline-offset-4 decoration-[#D49B38]/60 transition-colors"
                    >
                      WhatsApp us →
                    </a>
                  </>
                )}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
