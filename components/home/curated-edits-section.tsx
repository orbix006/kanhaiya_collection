import React from "react";
import Image from "next/image";
import { MessageCircle } from "lucide-react";

const CUSTOM_BANNER_IMAGE = "/images/mathura-poshak-campaign.jpg";
const CUSTOM_WHATSAPP_URL =
  "https://wa.me/918240262142?text=Hi%20Kanhaiya%20Collection%2C%20I%20would%20like%20to%20request%20a%20customisation%20for%20my%20order.";

export function CuratedEditsSection() {
  return (
    <section
      aria-label="Bespoke and Custom Orders via WhatsApp"
      className="w-full bg-transparent border-b border-[#E6D8C0]/60 py-10 sm:py-14 lg:py-16"
    >
      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative min-h-[340px] sm:min-h-[380px] lg:min-h-[420px] w-full rounded-2xl overflow-hidden border border-[#9E2A47]/25 shadow-lg flex items-center">
          {/* Single High-Resolution Background Image (easy to swap via CUSTOM_BANNER_IMAGE) */}
          <Image
            src={CUSTOM_BANNER_IMAGE}
            alt="Handcrafted Thakur Ji Poshak, Chitrapatt frames, and custom Shringar ensembles"
            fill
            sizes="(max-width: 1280px) 100vw, 1280px"
            className="object-cover object-center w-full h-full"
          />

          {/* Dark-to-Marina Contrast Gradient Overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#2C1810]/85 via-[#2C1810]/70 to-[#2C1810]/40"
          />

          {/* Foreground Copy & WhatsApp CTA */}
          <div className="relative z-10 w-full px-5 pt-6 pb-6 sm:p-10 sm:pb-10 lg:p-14">
            <div className="max-w-2xl space-y-4 sm:space-y-5">
              <p className="inline-flex items-center rounded-full bg-[#FAF4E8]/15 border border-[#E6D8C0]/40 px-3 py-1 text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#E6D8C0] backdrop-blur-xs">
                BESPOKE &amp; CUSTOM ORDERS
              </p>

              <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#FAF4E8] leading-[1.18]">
                Need a Custom Poshak, Frame, or Shringar Set?
              </h2>

              <p className="text-sm sm:text-base text-[#FAF4E8]/90 font-sans leading-relaxed max-w-xl">
                For customisation, special sizing, or bulk temple orders, text us directly on WhatsApp and our team will assist you.
              </p>

              <div className="pt-2">
                <a
                  href={CUSTOM_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit items-center justify-center gap-2 whitespace-nowrap bg-[#25D366] hover:bg-[#1ebe5d] text-white px-4 py-2.5 sm:px-6 sm:py-3.5 text-xs sm:text-sm font-semibold rounded-full shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF4E8]"
                >
                  <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">Chat on WhatsApp</span>
                  <span className="hidden sm:inline">Chat on WhatsApp for Customisation</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
